/**
 * cliente-avisos-cron: e-mails que a Pilar manda ao cliente do escritório sem clique (SPEC 205).
 *
 * Chamada por pg_cron (cliente_avisos_disparar) com Authorization: Bearer <CRON_SECRET>:
 *   POST { "modo": "conferencia" }  a cada 5 min: o escritório confirmou ou recusou o comprovante
 *   POST { "modo": "lembrete" }     09h de Brasília: parcela que vence em até 3 dias, só para
 *                                   empresa que ligou o serviço lembrete_vencimento
 *
 * Quem recebe é decidido no banco (conferencias_para_avisar e lembretes_para_enviar).
 */

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

import { cronAutorizado } from "../_shared/cron-auth.ts";
import { sendEmail, templateCobrancaDireta, templateConferenciaPagamento } from "../_shared/email/index.ts";
import { origemDaEntradaExterna } from "../_shared/entradas-externas.ts";
import { createLogger } from "../_shared/logger.ts";
import { withSentry } from "../_shared/sentry.ts";
import { avisarConferencias, type Conferencia, enviarLembretes, type Lembrete } from "./regras.ts";

const log = createLogger("cliente-avisos-cron");

const brl = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
const dataBr = (iso: string) => iso.split("-").reverse().join("/");
const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

serve(
  withSentry("cliente-avisos-cron", async (req) => {
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
    if (!cronAutorizado(req.headers, Deno.env.get("CRON_SECRET") ?? "")) return json({ error: "Unauthorized" }, 401);

    const { modo } = (await req.json().catch(() => ({}))) as { modo?: string };
    if (modo !== "conferencia" && modo !== "lembrete") {
      return json({ error: "modo deve ser 'conferencia' ou 'lembrete'" }, 400);
    }

    const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", {
      auth: { persistSession: false },
    });
    const portal = origemDaEntradaExterna("portal");
    const financeiro = (projetoId: string) => `${portal}/cliente/projeto/${projetoId}/financeiro`;

    if (modo === "conferencia") {
      const { data, error } = await admin.rpc("conferencias_para_avisar");
      if (error) {
        log.error("falha ao buscar conferências", error);
        return json({ error: "Query failed" }, 500);
      }
      const resumo = await avisarConferencias((data ?? []) as Conferencia[], {
        enviar: (c) =>
          sendEmail({
            classe: "escritorio",
            tipo: `pagamento_${c.status}`,
            to: c.cliente_email,
            empresa: { id: c.empresa_id, nome: c.empresa_nome, email: c.empresa_email },
            referencia: { tipo: "pagamento_informado", id: c.informe_id },
            idempotencyKey: `conferencia-${c.informe_id}-${c.status}-${c.cliente_email}`,
            ...templateConferenciaPagamento({
              nomeCliente: c.cliente_nome,
              empresaNome: c.empresa_nome,
              projetoNome: c.projeto_nome,
              descricao: c.descricao,
              valorFormatado: brl(Number(c.valor)),
              faltaFormatado: c.falta === null ? undefined : brl(Number(c.falta)),
              pagoEm: dataBr(c.pago_em),
              motivoRecusa: c.status === "recusado" ? (c.motivo ?? "") : null,
              portalUrl: financeiro(c.projeto_id),
            }),
          }),
        marcar: async (c) => {
          const { error: erro } = await admin
            .from("pagamentos_informados")
            .update({ cliente_avisado_status: c.status })
            .eq("id", c.informe_id);
          if (erro) throw erro;
        },
        aoFalhar: (c, erro) => log.error("aviso de conferência falhou", erro, { informe_id: c.informe_id }),
      });
      log.info("conferências avisadas", { ...resumo });
      return json({ success: true, ...resumo }, 200);
    }

    const { data, error } = await admin.rpc("lembretes_para_enviar");
    if (error) {
      log.error("falha ao buscar lembretes", error);
      await admin.rpc("registrar_heartbeat_agente", { p_agent_type: "lembrete_vencimento_cron", p_status: "failed" });
      return json({ error: "Query failed" }, 500);
    }
    const empresas = new Set<string>();
    const resumo = await enviarLembretes((data ?? []) as Lembrete[], {
      enviar: (l) =>
        sendEmail({
          classe: "escritorio",
          tipo: "cobranca_etapa_1",
          to: l.cliente_email,
          empresa: { id: l.empresa_id, nome: l.empresa_nome, email: l.empresa_email },
          referencia: { tipo: "receita", id: l.receita_id },
          // Mesma chave do cobranca-enviar: aprovar na mesma hora não manda dois.
          idempotencyKey: `cobranca-${l.cobranca_id}`,
          ...templateCobrancaDireta({
            clienteNome: l.cliente_nome,
            empresaNome: l.empresa_nome,
            descricao: l.descricao,
            valorFormatado: brl(Number(l.valor)),
            dataVencimento: dataBr(l.data_vencimento),
            vencida: false,
            pixChave: l.pix_chave ?? undefined,
            pixInstrucoes: l.pix_instrucoes ?? undefined,
            abertura: l.abertura,
            assunto: l.assunto,
            portalUrl: l.projeto_portal_id ? financeiro(l.projeto_portal_id) : undefined,
          }),
        }),
      marcar: async (l) => {
        const { error: erro } = await admin
          .from("cobrancas")
          .update({ status: "enviada", automatica: true, decidida_em: new Date().toISOString() })
          .eq("id", l.cobranca_id)
          .eq("status", "rascunho");
        if (erro) throw erro;
        empresas.add(l.empresa_id);
      },
      aoFalhar: (l, erro) => log.error("lembrete falhou", erro, { cobranca_id: l.cobranca_id }),
    });

    // A pendência "Cobrança pronta" sai da fila de quem teve lembrete enviado.
    for (const empresaId of empresas) await admin.rpc("agente_pendencias_varrer", { p_empresa: empresaId });
    await admin.rpc("registrar_heartbeat_agente", {
      p_agent_type: "lembrete_vencimento_cron",
      p_status: resumo.falhas > 0 && resumo.enviados === 0 ? "failed" : "ok",
      p_detail: resumo,
    });
    log.info("lembretes enviados", { ...resumo });
    return json({ success: true, ...resumo }, 200);
  })
);
