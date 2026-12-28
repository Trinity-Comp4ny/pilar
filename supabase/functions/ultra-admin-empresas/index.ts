/**
 * Edge function: ultra-admin-empresas
 *
 * GET    /ultra-admin-empresas           → lista empresas (com contagem de usuários)
 * GET    /ultra-admin-empresas?id=<uuid> → detalhe: empresa + usuários
 * POST   /ultra-admin-empresas           → criar empresa + assinatura Starter + convidar dono
 * PUT    /ultra-admin-empresas           → atualizar empresa (dados, features, plano,
 *                                          converter_pagante = cancelar convite,
 *                                          marcar_convidada)
 * DELETE /ultra-admin-empresas           → excluir empresa arquivada ou em retenção (SPEC 117)
 *
 * Requer role = ultra_admin.
 */

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

import { isUUID, jsonResponse, optionsResponse, safeErrorResponse, getTrustedOrigin } from "../_shared/cors.ts";
import { requireUltraAdmin } from "../_shared/admin-auth.ts";
import { logAction } from "../_shared/audit.ts";
import { withSentry } from "../_shared/sentry.ts";
import { listarAcessos, ultimoAcesso } from "../_shared/ultimo-acesso.ts";
import { desconectarAgenda } from "../_shared/google-agenda-desconectar.ts";
import { createLogger } from "../_shared/logger.ts";
import { lerAcaoEmMassa, lerExclusaoEmpresa, lerNovaEmpresa } from "./entrada.ts";

const log = createLogger("ultra-admin-empresas");

// Espelha universal:true de src/lib/features.ts / _universal_features() no
// banco (migration 20260845000000). Coberto por teste de sincronia em
// src/lib/features.test.ts. Ver ADR 0026.
const UNIVERSAL_FEATURES = new Set([
  "relatorios",
  "leads",
  "propostas",
  "clientes",
  "projetos",
  "mapa",
  "financeiro",
  "pessoas",
  "metas",
  "portal_cliente",
  "ai_chat",
  "obras",
  "obras_fornecedores",
  "obras_clima",
  "obras_diario",
  "obras_cronograma",
  "obras_cotacoes",
  "obras_estoque",
  "obras_conta",
]);

// Empresa convidada (SPEC 078/104): não paga e não está em prazo. É computado,
// sem coluna: assinatura active sem Asaas, ou nenhuma assinatura (empresas
// antigas criadas antes de existir pilar_subscriptions).
function ehConvidada(sub: { status?: string | null; asaas_subscription_id?: string | null } | null): boolean {
  if (!sub) return true;
  return sub.status === "active" && !sub.asaas_subscription_id;
}

serve(
  withSentry("ultra-admin-empresas", async (req) => {
    if (req.method === "OPTIONS") return optionsResponse(req);

    const auth = await requireUltraAdmin(req);
    if (auth.error) return auth.error;
    const { svc, userId, actorEmail } = auth;

    const url = new URL(req.url);

    // ─── GET: lista ou detalhe ─────────────────────────────────────────────
    if (req.method === "GET") {
      const id = url.searchParams.get("id");

      if (id) {
        if (!isUUID(id)) return safeErrorResponse(400, "id inválido", req);

        const [{ data: empresa, error: empErr }, { data: usuarios, error: usrErr }, { data: convites }] =
          await Promise.all([
            svc.from("empresas").select("*").eq("id", id).single(),
            svc
              .from("profiles")
              .select(
                "id, nome, email, role, financeiro_delegado, equipe_delegado, metas_delegado, funcao, linkedin_url, contato"
              )
              .eq("empresa_id", id)
              .is("desativado_em", null),
            svc
              .from("convites")
              .select("id, email, nome, cargo, expira_em")
              .eq("empresa_id", id)
              .is("usado_em", null)
              .gt("expira_em", new Date().toISOString()),
          ]);

        if (empErr || !empresa) return safeErrorResponse(404, "Empresa não encontrada", req);
        if (usrErr) return safeErrorResponse(500, "Falha ao buscar usuários da empresa", req);

        // Buscar plano da empresa + limites de capacidade do plano + estado de
        // cobrança (spec 078): "isento" é computado (status active sem
        // asaas_subscription_id), sem coluna nova — reusa o campo que a
        // integração de assinatura real já preenche quando existir.
        const { data: sub } = await svc
          .from("pilar_subscriptions")
          .select(
            "plan_id, status, trial_ends_at, asaas_subscription_id, pilar_subscription_plans(slug, max_projetos, max_usuarios)"
          )
          .eq("empresa_id", id)
          .maybeSingle();

        const plan = sub?.pilar_subscription_plans as {
          slug?: string;
          max_projetos?: number | null;
          max_usuarios?: number | null;
        } | null;

        // Uso (SPEC 117): projetos em aberto e último login de cada pessoa.
        const [{ count: projetosAtivos }, acessos] = await Promise.all([
          svc
            .from("projetos")
            .select("id", { count: "exact", head: true })
            .eq("empresa_id", id)
            .is("deleted_at", null)
            .not("status", "in", '("Concluído","Cancelado")'),
          listarAcessos(svc),
        ]);
        const usuariosComAcesso = (usuarios ?? []).map((u) => ({
          ...u,
          last_sign_in_at: acessos.get(u.id)?.lastSignInAt ?? null,
        }));

        return jsonResponse(
          {
            empresa,
            plano: plan?.slug ?? "starter",
            // Padrão do plano. O override (empresa.max_projetos_override /
            // max_usuarios_override, já incluso em `empresa` via select "*")
            // vale por cima quando não for null. Ver spec 052, requisito 8.
            planoMaxProjetos: plan?.max_projetos ?? null,
            planoMaxUsuarios: plan?.max_usuarios ?? null,
            cobranca: {
              status: sub?.status ?? null,
              trial_ends_at: sub?.trial_ends_at ?? null,
              is_paying: !!sub?.asaas_subscription_id,
              convidada: ehConvidada(sub),
            },
            uso: {
              projetos_ativos: projetosAtivos ?? 0,
              ultimo_acesso: ultimoAcesso(
                usuariosComAcesso.map((u) => u.id),
                acessos
              ),
            },
            usuarios: usuariosComAcesso,
            convites: convites ?? [],
          },
          200,
          req
        );
      }

      // Lista todas as empresas
      const { data: empresas, error } = await svc
        .from("empresas")
        .select("id, nome, cnpj, status, features, created_at")
        .is("deleted_at", null)
        .order("created_at", { ascending: false });

      if (error) return safeErrorResponse(500, error.message, req);

      // Contar usuários por empresa
      const ids = (empresas ?? []).map((e) => e.id);
      const [{ data: counts }, acessos] = await Promise.all([
        svc.from("profiles").select("id, empresa_id").in("empresa_id", ids).is("desativado_em", null),
        listarAcessos(svc),
      ]);

      const countMap: Record<string, number> = {};
      const usuariosPorEmpresa = new Map<string, string[]>();
      for (const row of counts ?? []) {
        if (!row.empresa_id) continue;
        countMap[row.empresa_id] = (countMap[row.empresa_id] ?? 0) + 1;
        usuariosPorEmpresa.set(row.empresa_id, [...(usuariosPorEmpresa.get(row.empresa_id) ?? []), row.id]);
      }

      // Buscar planos
      const { data: subs } = await svc
        .from("pilar_subscriptions")
        .select("empresa_id, status, trial_ends_at, asaas_subscription_id, pilar_subscription_plans(slug)")
        .in("empresa_id", ids);

      const subMap = new Map((subs ?? []).map((sub) => [sub.empresa_id, sub]));

      const result = (empresas ?? []).map((e) => {
        const sub = subMap.get(e.id) ?? null;
        return {
          ...e,
          usersCount: countMap[e.id] ?? 0,
          ultimo_acesso: ultimoAcesso(usuariosPorEmpresa.get(e.id) ?? [], acessos),
          plano: (sub?.pilar_subscription_plans as { slug?: string } | null)?.slug ?? "starter",
          cobranca: {
            status: sub?.status ?? null,
            trial_ends_at: sub?.trial_ends_at ?? null,
            is_paying: !!sub?.asaas_subscription_id,
            convidada: ehConvidada(sub),
          },
        };
      });

      return jsonResponse(result, 200, req);
    }

    // ─── POST: criar empresa + assinatura Starter + convidar dono ─────────
    if (req.method === "POST") {
      const nova = lerNovaEmpresa(await req.json().catch(() => null));
      if (!nova.ok) return safeErrorResponse(400, nova.error, req);
      const { nome, cnpj, ownerEmail, ownerNome, site, porte, disciplinas, origem } = nova.data;

      // 1. Cria a empresa (service_role bypassa RLS)
      const { data: empresa, error: empErr } = await svc
        .from("empresas")
        .insert({
          nome,
          cnpj,
          email: ownerEmail,
          status: "active",
          created_by: userId,
          site,
          porte,
          disciplinas,
          origem,
        })
        .select("id, nome")
        .single();

      if (empErr || !empresa) return safeErrorResponse(400, empErr?.message ?? "Falha ao criar empresa", req);

      // 2. Assinatura Starter ativa (plano resolvido por slug em runtime)
      const { data: plan } = await svc
        .from("pilar_subscription_plans")
        .select("id")
        .eq("slug", "starter")
        .maybeSingle();

      if (plan?.id) {
        await svc.from("pilar_subscriptions").insert({ empresa_id: empresa.id, plan_id: plan.id, status: "active" });
      }

      // 3. Convida o dono como admin (reusa convites + inviteUserByEmail)
      let inviteWarning: string | null = null;
      const redirectOrigin = getTrustedOrigin(req);
      if (!redirectOrigin) {
        inviteWarning = "Empresa criada, mas o convite não foi enviado (origin não permitido). Reenvie pelo detalhe.";
      } else {
        const { data: inviteToken, error: convErr } = await svc.rpc("admin_create_convite", {
          p_empresa_id: empresa.id,
          p_email: ownerEmail,
          p_cargo: "admin",
          p_nome: ownerNome,
        });

        if (convErr || !inviteToken) {
          inviteWarning = "Empresa criada, mas falha ao gerar o convite do dono. Convide pelo detalhe da empresa.";
        } else {
          const { error: inviteError } = await svc.auth.admin.inviteUserByEmail(ownerEmail, {
            redirectTo: `${redirectOrigin}/profile-setup`,
            data: { invite_token: inviteToken, nome: ownerNome ?? "" },
          });
          if (inviteError) {
            inviteWarning = "Empresa criada, mas o e-mail de convite ao dono falhou. Reenvie pelo detalhe da empresa.";
          }
        }
      }

      await logAction(svc, {
        actorId: userId,
        actorEmail,
        actorRole: "ultra_admin",
        action: "create_company",
        category: "empresa",
        targetType: "empresa",
        targetId: empresa.id,
        targetName: empresa.nome,
        empresaId: empresa.id,
        metadata: { owner_email: ownerEmail, plano: "starter", origem, invite_warning: inviteWarning },
        req,
      });

      return jsonResponse({ success: true, empresa_id: empresa.id, warning: inviteWarning }, 200, req);
    }

    // ─── PUT ?action=bulk-feature: liga/desliga uma feature em N empresas ───
    // Ação em massa (spec 035). O preview de contagem é feito no front a partir
    // da lista de empresas (que já traz features); aqui só se escreve.
    if (req.method === "PUT" && url.searchParams.get("action") === "bulk-feature") {
      const acao = lerAcaoEmMassa(await req.json().catch(() => null));
      if (!acao.ok) return safeErrorResponse(400, acao.error, req);
      const { feature, value, scope, parent } = acao.data;
      // ADR 0026: feature universal não passa por empresas.features (toda empresa
      // já tem). A UI (BulkFeatureManager) já restringe a lista, mas o endpoint
      // recusa direto, senão a ação em massa escreve um toggle que ninguém lê.
      if (UNIVERSAL_FEATURES.has(feature)) {
        return safeErrorResponse(
          400,
          `"${feature}" é universal (toda empresa já tem, sem toggle); ação em massa não se aplica`,
          req
        );
      }

      const { data: empresas, error: listErr } = await svc.from("empresas").select("id, features");
      if (listErr) return safeErrorResponse(500, listErr.message, req);

      const isSub = parent !== null;
      const targets = (empresas ?? []).filter((e) => {
        const f = (e.features ?? {}) as Record<string, unknown>;
        if (scope === "has_parent" && parent) return f[parent] === true;
        return true;
      });

      let affected = 0;
      const failures: string[] = [];
      await Promise.all(
        targets.map(async (e) => {
          const f = { ...((e.features ?? {}) as Record<string, unknown>) };
          // Estado atual com a MESMA semântica do front (herança pai→filho).
          const currently = isSub ? f[parent!] === true && f[feature] !== false : f[feature] === true;
          if (currently === value) return; // já no estado desejado: não escreve
          if (value) {
            if (isSub)
              delete f[feature]; // herda o pai (ligado)
            else f[feature] = true;
          } else {
            if (isSub)
              f[feature] = false; // desliga explícito
            else delete f[feature];
          }
          const { error } = await svc.from("empresas").update({ features: f }).eq("id", e.id);
          if (error) failures.push(error.message);
          else affected += 1;
        })
      );

      // Se nada foi aplicado e houve falhas, é erro (ex.: feature fora do catálogo,
      // recusada pela validação de empresas.features em todas as empresas).
      if (affected === 0 && failures.length > 0) {
        return safeErrorResponse(400, failures[0] ?? "Falha ao aplicar em massa", req);
      }

      await logAction(svc, {
        actorId: userId,
        actorEmail,
        actorRole: "ultra_admin",
        action: "bulk_toggle_feature",
        category: "empresa",
        targetType: "feature",
        targetName: feature,
        empresaId: null,
        metadata: { feature, value, scope, parent, affected, considered: targets.length, failures: failures.length },
        req,
      });

      return jsonResponse({ affected, considered: targets.length, failures: failures.length }, 200, req);
    }

    // ─── PUT: atualizar empresa (features, dados cadastrais, status, plano) ─
    if (req.method === "PUT") {
      const body = await req.json();
      const {
        empresa_id,
        features,
        nome,
        cnpj,
        status,
        plano,
        confirm_name,
        max_projetos_override,
        max_usuarios_override,
        converter_pagante,
        marcar_convidada,
      } = body ?? {};

      if (!isUUID(empresa_id)) return safeErrorResponse(400, "empresa_id inválido", req);

      const { data: emp } = await svc.from("empresas").select("nome, features, status").eq("id", empresa_id).single();
      if (!emp) return safeErrorResponse(404, "Empresa não encontrada", req);

      // Monta o update de empresas só com os campos enviados
      const empresaUpdate: Record<string, unknown> = {};
      if (features && typeof features === "object") empresaUpdate.features = features;
      if (typeof nome === "string" && nome.trim()) empresaUpdate.nome = nome.trim();
      if (typeof cnpj === "string") empresaUpdate.cnpj = cnpj.trim() || null;
      // Override de capacidade (spec 052, requisito 8): null limpa (volta a usar
      // o padrão do plano), inteiro >= 0 sobrescreve, undefined não mexe.
      for (const [key, value] of [
        ["max_projetos_override", max_projetos_override],
        ["max_usuarios_override", max_usuarios_override],
      ] as const) {
        if (value === undefined) continue;
        if (value === null) {
          empresaUpdate[key] = null;
          continue;
        }
        if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
          return safeErrorResponse(400, `${key} deve ser um inteiro >= 0 ou null`, req);
        }
        empresaUpdate[key] = value;
      }
      if (typeof status === "string") {
        if (!["active", "suspended", "cancelled"].includes(status)) {
          return safeErrorResponse(400, "status inválido", req);
        }
        // Guard destrutivo: suspender/cancelar exige confirmar digitando o nome.
        const isDestructive = (status === "suspended" || status === "cancelled") && status !== emp.status;
        if (isDestructive) {
          const typed = typeof confirm_name === "string" ? confirm_name.trim() : "";
          if (typed !== (emp.nome ?? "").trim()) {
            return safeErrorResponse(
              422,
              "Digite o nome exato da empresa para confirmar a suspensão ou cancelamento.",
              req
            );
          }
        }
        empresaUpdate.status = status;
      }

      if (Object.keys(empresaUpdate).length > 0) {
        const { error } = await svc.from("empresas").update(empresaUpdate).eq("id", empresa_id);
        if (error) return safeErrorResponse(400, error.message, req);
      }

      // Troca de plano (opcional): resolve o slug e faz upsert da assinatura
      if (typeof plano === "string") {
        if (!["starter", "pro", "enterprise"].includes(plano)) {
          return safeErrorResponse(400, "plano inválido", req);
        }
        const { data: plan } = await svc.from("pilar_subscription_plans").select("id").eq("slug", plano).maybeSingle();
        if (!plan?.id) return safeErrorResponse(400, "plano não encontrado", req);

        const { data: existingSub } = await svc
          .from("pilar_subscriptions")
          .select("id")
          .eq("empresa_id", empresa_id)
          .maybeSingle();

        if (existingSub?.id) {
          await svc.from("pilar_subscriptions").update({ plan_id: plan.id }).eq("id", existingSub.id);
        } else {
          await svc.from("pilar_subscriptions").insert({ empresa_id, plan_id: plan.id, status: "active" });
        }
      }

      // Marcar como convidada (SPEC 104): empresa que não paga (em teste,
      // vencida ou em prazo de cancelamento de convite) passa a usar sem
      // cobrança. Sai do modo leitura e para de receber aviso de trial.
      if (marcar_convidada && typeof marcar_convidada === "object") {
        const confirmName = String((marcar_convidada as { confirm_name?: unknown }).confirm_name ?? "").trim();
        if (confirmName !== (emp.nome ?? "").trim()) {
          return safeErrorResponse(422, "Digite o nome exato da empresa para confirmar o convite.", req);
        }

        const { data: sub } = await svc
          .from("pilar_subscriptions")
          .select("id, status, asaas_subscription_id")
          .eq("empresa_id", empresa_id)
          .maybeSingle();

        if (sub?.asaas_subscription_id) {
          return safeErrorResponse(
            409,
            "Empresa pagante: cancele a assinatura no Asaas antes de marcar como convidada.",
            req
          );
        }
        if (ehConvidada(sub)) {
          return safeErrorResponse(409, "Empresa já é convidada.", req);
        }

        const { error: subErr } = await svc
          .from("pilar_subscriptions")
          .update({
            status: "active",
            trial_ends_at: null,
            trial_warning_7d_sent_at: null,
            trial_warning_3d_sent_at: null,
            trial_warning_1d_sent_at: null,
          })
          .eq("id", sub!.id);
        if (subErr) return safeErrorResponse(400, subErr.message, req);

        const { error: leituraErr } = await svc
          .from("empresas")
          .update({ leitura_desde: null, retencao_aviso_60d_sent_at: null, retencao_aviso_85d_sent_at: null })
          .eq("id", empresa_id);
        if (leituraErr) return safeErrorResponse(400, leituraErr.message, req);

        await logAction(svc, {
          actorId: userId,
          actorEmail,
          actorRole: "ultra_admin",
          action: "mark_company_invited",
          category: "empresa",
          targetType: "empresa",
          targetId: empresa_id,
          targetName: emp.nome || empresa_id,
          empresaId: empresa_id,
          metadata: { old_status: sub?.status ?? null },
          req,
        });

        return jsonResponse({ success: true }, 200, req);
      }

      // Cancelar convite (spec 078 "converter para pagante", SPEC 104): reusa
      // a máquina de estados do trial (mesmo cron de aviso/expiração, mesmo
      // TrialBanner, mesmo gate de acesso). A empresa segue com acesso normal
      // até trial_ends_at e, se não assinar no prazo, entra em modo leitura
      // como um trial vencido.
      if (converter_pagante && typeof converter_pagante === "object") {
        const diasPrazo = Number((converter_pagante as { dias_prazo?: unknown }).dias_prazo);
        const confirmName = String((converter_pagante as { confirm_name?: unknown }).confirm_name ?? "").trim();

        if (!Number.isInteger(diasPrazo) || diasPrazo < 1 || diasPrazo > 365) {
          return safeErrorResponse(400, "dias_prazo deve ser um inteiro entre 1 e 365", req);
        }
        if (confirmName !== (emp.nome ?? "").trim()) {
          return safeErrorResponse(422, "Digite o nome exato da empresa para confirmar a conversão.", req);
        }

        const { data: sub } = await svc
          .from("pilar_subscriptions")
          .select("id, status, asaas_subscription_id")
          .eq("empresa_id", empresa_id)
          .maybeSingle();

        if (sub?.asaas_subscription_id) {
          return safeErrorResponse(409, "Empresa já é pagante (tem assinatura Asaas vinculada).", req);
        }
        if (!ehConvidada(sub)) {
          return safeErrorResponse(
            409,
            `Só é possível cancelar o convite de empresa convidada (status atual: ${sub?.status}).`,
            req
          );
        }

        const trialEndsAt = new Date(Date.now() + diasPrazo * 24 * 60 * 60 * 1000).toISOString();
        const prazo = {
          status: "trialing",
          trial_ends_at: trialEndsAt,
          trial_warning_7d_sent_at: null,
          trial_warning_3d_sent_at: null,
          trial_warning_1d_sent_at: null,
        };

        if (sub) {
          const { error: convErr } = await svc.from("pilar_subscriptions").update(prazo).eq("id", sub.id);
          if (convErr) return safeErrorResponse(400, convErr.message, req);
        } else {
          // Convidada antiga, sem linha de assinatura (SPEC 104): nasce no
          // plano de entrada, o mesmo do cadastro self-serve.
          const { data: planoEntrada } = await svc
            .from("pilar_subscription_plans")
            .select("id")
            .eq("ativo", true)
            .order("preco_mensal", { ascending: true })
            .limit(1)
            .maybeSingle();
          if (!planoEntrada?.id) return safeErrorResponse(500, "Nenhum plano ativo para criar a assinatura.", req);
          const { error: insErr } = await svc
            .from("pilar_subscriptions")
            .insert({ empresa_id, plan_id: planoEntrada.id, ...prazo });
          if (insErr) return safeErrorResponse(400, insErr.message, req);
        }

        await logAction(svc, {
          actorId: userId,
          actorEmail,
          actorRole: "ultra_admin",
          action: "convert_to_paid",
          category: "empresa",
          targetType: "empresa",
          targetId: empresa_id,
          targetName: emp.nome || empresa_id,
          empresaId: empresa_id,
          metadata: { dias_prazo: diasPrazo, trial_ends_at: trialEndsAt },
          req,
        });

        return jsonResponse({ success: true, trial_ends_at: trialEndsAt }, 200, req);
      }

      await logAction(svc, {
        actorId: userId,
        actorEmail,
        actorRole: "ultra_admin",
        action: "update_company",
        category: "empresa",
        targetType: "empresa",
        targetId: empresa_id,
        targetName: (typeof nome === "string" && nome.trim()) || emp.nome || empresa_id,
        empresaId: empresa_id,
        metadata: {
          fields: Object.keys(empresaUpdate),
          plano: typeof plano === "string" ? plano : undefined,
          old_status: emp.status,
          new_status: typeof status === "string" ? status : undefined,
        },
        req,
      });

      return jsonResponse({ success: true }, 200, req);
    }

    // ─── DELETE: excluir empresa arquivada ou em retenção (SPEC 117) ───────
    // Mesmo caminho da retenção pós-trial (ADR 0043): a RPC anonimiza o fiscal,
    // apaga o resto e deixa a empresa soft-deleted; aqui apagamos os logins
    // depois, porque a RPC não alcança o schema auth. Duas travas: só empresa
    // sem uso ativo (arquivada ou em retenção), e nunca uma empresa que tenha
    // ultra admin dentro (apagaria o acesso de quem administra a plataforma).
    if (req.method === "DELETE") {
      const entrada = lerExclusaoEmpresa(await req.json().catch(() => null));
      if (!entrada.ok) return safeErrorResponse(400, entrada.error, req);
      const { empresaId, confirmName, motivo } = entrada.data;

      const { data: emp } = await svc
        .from("empresas")
        .select("nome, status, deleted_at, leitura_desde, preservar_dados")
        .eq("id", empresaId)
        .maybeSingle();
      if (!emp || emp.deleted_at) return safeErrorResponse(404, "Empresa não encontrada", req);
      // Arquivada, ou em retenção pós-trial (só leitura) sem "preservar dados":
      // nos dois casos já não há uso ativo. Empresa em uso precisa ser arquivada antes.
      const emRetencao = !!emp.leitura_desde && !emp.preservar_dados;
      if (emp.status !== "cancelled" && !emRetencao) {
        return safeErrorResponse(409, "Arquive a empresa antes de excluir.", req);
      }
      if (confirmName !== (emp.nome ?? "").trim()) {
        return safeErrorResponse(422, "Digite o nome exato da empresa para confirmar a exclusão.", req);
      }

      const { data: profiles, error: profErr } = await svc
        .from("profiles")
        .select("id, role")
        .eq("empresa_id", empresaId);
      if (profErr) return safeErrorResponse(500, "Falha ao ler os usuários da empresa", req);
      if ((profiles ?? []).some((p) => p.role === "ultra_admin" || p.id === userId)) {
        return safeErrorResponse(409, "A empresa tem um ultra admin entre os usuários. Mova esse acesso antes.", req);
      }

      // Antes de apagar as linhas, que levam a chave embora sem revogar o acesso.
      for (const p of profiles ?? []) {
        const r = await desconectarAgenda(svc, p.id);
        if (!r.ok) log.error("desligar Google Agenda falhou", null, { user_id: p.id, erro: r.erro });
      }

      const { error: rpcErr } = await svc.rpc("excluir_empresa_retencao", {
        p_empresa_id: empresaId,
        p_motivo: `Exclusão manual no portal ultra admin: ${motivo}`,
      });
      if (rpcErr) return safeErrorResponse(500, "Não foi possível excluir os dados da empresa", req);

      let loginsComFalha = 0;
      for (const p of profiles ?? []) {
        const { error } = await svc.auth.admin.deleteUser(p.id);
        if (error) loginsComFalha += 1;
      }

      await logAction(svc, {
        actorId: userId,
        actorEmail,
        actorRole: "ultra_admin",
        action: "delete_company",
        category: "empresa",
        targetType: "empresa",
        targetId: empresaId,
        targetName: emp.nome || empresaId,
        empresaId,
        metadata: { motivo, usuarios: (profiles ?? []).length, logins_com_falha: loginsComFalha },
        req,
      });

      return jsonResponse({ success: true, logins_com_falha: loginsComFalha }, 200, req);
    }

    return safeErrorResponse(405, "Method not allowed", req);
  })
);
