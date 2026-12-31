// ai-chat — Copiloto conversacional da Pilar (MVP consultivo, read-only).
//
// Fluxo: mensagem do usuário → ORQUESTRADOR classifica a intenção → aciona o
// AGENTE DE DOMÍNIO (read-only, via RLS/JWT do usuário) que coleta os dados →
// gera a resposta em linguagem natural. NADA é gravado no domínio — só o histórico
// do chat. Escrita de dados virá numa próxima fase, com card de confirmação + gate.
//
// Segurança: todas as leituras de domínio usam o client autenticado (RLS ativa),
// nunca service_role. Isolamento por empresa é garantido pelas policies, não por
// filtro manual. (Corrige por construção o padrão service_role dos ai-* legados.)

//
// Organização (2026-10-08): o arquivo de 1.767 linhas foi dividido sem mudar código.
// index.ts ficou só com o handler; o resto vive em módulos vizinhos:
//   schemas.ts (entrada, intenção, extrações) · prompts.ts · entidades.ts (o que o
//   chat sabe criar) · contexto.ts (histórico e sanitização) · coleta.ts (dados por
//   agente, via RLS) · resposta.ts (SSE, débito de tokens, log) · consulta.ts (turno de
//   consulta) · investigar.ts, redacao.ts e conferencia.ts (busca, escrita e conferência,
//   SPEC 213) · criacao.ts (fluxo de criação com rascunho).

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { withSentry, setSentryUser } from "../_shared/sentry.ts";
import { extrairJwtBearer, getCorsHeaders, jsonResponse, optionsResponse, recusarAppExterno } from "../_shared/cors.ts";
import { contaBloqueada } from "../_shared/conta-bloqueada.ts";
import {
  createAuthClient,
  createAdminClient,
  checkRateLimit,
  verificarTokens,
  mensagemBloqueioTokens,
  modeloEmUso,
  releaseAtual,
  respostaDeErroIa,
} from "../_shared/ai-client.ts";
import { comAvisoDeArquivos, comConteudoDosArquivos } from "./arquivo.ts";
import { responderConsulta, streamConsulta } from "./consulta.ts";
import { carregarFoco, carregarHistorico, SEM_HISTORICO } from "./contexto.ts";
import { filaDeGravacao } from "./fila.ts";
import { processarAtualizacao, responderIndisponivel } from "./atualizar.ts";
import { processarCriacao } from "./criacao.ts";
import { ConfirmacaoSchema, confirmarRegistro, processarRegistro } from "./registrar.ts";
import { ENTIDADE_CFG } from "./entidades.ts";
import { logAction, recordAndSaldo, respondFinal } from "./resposta.ts";
import { classificarIntencao } from "./roteamento.ts";
import { AGENTE_LABEL, FEATURE_KEY, RequestSchema } from "./schemas.ts";
import { tituloDaConversa } from "./titulo.ts";

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------
serve(
  withSentry("ai-chat", async (req: Request) => {
    if (req.method === "OPTIONS") return optionsResponse(req);

    // O client sinaliza streaming via Accept: text/event-stream (fetch direto).
    // functions.invoke (fallback buffered) não manda esse header → resposta JSON.
    const wantsStream = (req.headers.get("accept") ?? "").includes("text/event-stream");

    const fila = filaDeGravacao();
    try {
      const jwt = extrairJwtBearer(req);
      if (!jwt) return jsonResponse({ error: "Não autenticado" }, 401, req);
      const authClient = createAuthClient(req);
      const adminClient = createAdminClient();

      const {
        data: { user },
        error: userError,
      } = await authClient.auth.getUser(jwt);
      if (userError || !user) return jsonResponse({ error: "Não autenticado" }, 401, req);
      // Token de app externo (ChatGPT, Claude) é só leitura e só pelo conector (SPEC 151).
      const appExterno = recusarAppExterno(req);
      if (appExterno) return appExterno;

      if (await contaBloqueada(authClient, user.id)) return jsonResponse({ error: "Acesso suspenso" }, 403, req);
      const { data: profile } = await authClient.from("profiles").select("empresa_id").eq("id", user.id).single();
      if (!profile?.empresa_id) return jsonResponse({ error: "Perfil não encontrado" }, 403, req);
      const empresaId = profile.empresa_id as string;
      setSentryUser({ id: user.id, empresa_id: empresaId });

      const body = await req.json().catch(() => ({}));
      // O sim do card de cadastro não é mensagem: não passa por modelo nem gasta token.
      const confirmacao = ConfirmacaoSchema.safeParse(body);
      if (confirmacao.success) {
        const r = await confirmarRegistro(adminClient, user.id, confirmacao.data.confirmacao);
        return jsonResponse(r.corpo, r.status, req);
      }
      const parsed = RequestSchema.safeParse(body);
      if (!parsed.success) {
        return jsonResponse({ error: parsed.error.issues[0]?.message ?? "payload inválido" }, 400, req);
      }
      const { message, projetoId, arquivos = [], anexo } = parsed.data;

      // Quatro leituras que não dependem uma da outra: em fila, somavam mais de 2 s de espera.
      const [dentroDoLimite, gateTokens, historico, focoProjeto] = await Promise.all([
        checkRateLimit(adminClient, empresaId),
        // Gate de tokens (Fase 2, spec 075; teto por usuário na spec 094): bloqueia
        // ANTES de gastar no provider.
        verificarTokens(adminClient, empresaId, user.id),
        // Transcript lido ANTES de gravar a mensagem atual (contexto = turnos anteriores).
        parsed.data.sessionId ? carregarHistorico(authClient, parsed.data.sessionId) : SEM_HISTORICO,
        projetoId ? carregarFoco(authClient, projetoId) : "",
      ]);
      if (!dentroDoLimite) {
        return jsonResponse(
          { error: "Muitas chamadas de IA em sequência. Aguarde um minuto e tente de novo." },
          429,
          req
        );
      }
      if (!gateTokens.ok && gateTokens.motivo) {
        return jsonResponse({ error: mensagemBloqueioTokens(gateTokens.motivo), motivo: gateTokens.motivo }, 402, req);
      }

      // Sessão: cria se não veio (via RLS — o usuário é o dono).
      let sessionId = parsed.data.sessionId;
      if (!sessionId) {
        const { data: sess, error: sessErr } = await authClient
          .from("chat_sessions")
          .insert({ empresa_id: empresaId, user_id: user.id, titulo: tituloDaConversa(message) })
          .select("id")
          .single();
        if (sessErr || !sess) return jsonResponse({ error: "Falha ao criar sessão" }, 500, req);
        sessionId = sess.id as string;
      }

      // Grava a mensagem do usuário enquanto o orquestrador decide.
      const sessao = sessionId;
      fila.por(() =>
        authClient.from("chat_messages").insert({
          session_id: sessao,
          role: "user",
          content: message,
          ...(anexo && { meta: { arquivo: anexo } }),
        })
      );

      // 1) Orquestrador classifica a intenção (considerando o contexto da conversa):
      //    modelo de decisão quando configurado, modelo de texto quando ele hesita (SPEC 109).
      const rota = await classificarIntencao({
        historico: comAvisoDeArquivos(historico, arquivos),
        message,
        focoProjeto,
        empresaId,
        conversationId: sessionId,
      });
      await fila.esperar();
      const modo = rota.data.modo;
      const agente = (modo === "consulta" && parsed.data.agente) || rota.data.agente;

      const turno = {
        db: authClient,
        admin: adminClient,
        req,
        wantsStream,
        sessionId,
        userId: user.id,
        empresaId,
        message,
        agente,
        label: AGENTE_LABEL[agente],
        motivo: rota.data.motivo,
        tokens: { in: rota.tokensEntrada, out: rota.tokensSaida, calls: rota.attempts },
      };

      // "Cadastra esse cliente" com o arquivo na conversa: os dados saem dele.
      const historicoComDados = comConteudoDosArquivos(historico, arquivos);

      // ─── MODO AÇÃO ─── Dispatch por entidade (config em ENTIDADE_CFG).
      if (modo === "acao") {
        if (rota.data.entidade === "registro") {
          return await processarRegistro({ ...turno, historico: historicoComDados, focoProjeto });
        }
        const cfg = rota.data.entidade ? ENTIDADE_CFG[rota.data.entidade] : undefined;
        if (cfg) {
          return await processarCriacao({
            db: authClient,
            admin: adminClient,
            req,
            wantsStream,
            sessionId,
            empresaId,
            userId: user.id,
            historico: historicoComDados,
            arquivo: anexo?.chave ?? arquivos.at(-1)?.nome,
            message,
            motivo: rota.data.motivo,
            rotaTok: { in: rota.tokensEntrada, out: rota.tokensSaida, calls: rota.attempts },
            ...cfg,
          });
        }

        return await responderIndisponivel(turno);
      }

      // ─── MODO OPERAÇÃO ─── Ação sobre entidade existente. O card lista candidatos e escolhe o alvo.
      if (rota.data.operacao === "nao_suportada" && modo === "operacao") return await responderIndisponivel(turno);
      if (rota.data.operacao === "atualizar" && modo === "operacao") {
        return await processarAtualizacao({ ...turno, historico, focoProjeto });
      }
      if (modo === "operacao" && rota.data.operacao) {
        const label = AGENTE_LABEL[agente];
        const { data: run, error: runErr } = await authClient
          .from("agent_runs")
          .insert({
            empresa_id: empresaId,
            agent_type: "acao",
            status: "pending_review",
            entity_type: rota.data.operacao,
            input: { message },
            result: { acao: rota.data.operacao },
            model: modeloEmUso(FEATURE_KEY),
            release: releaseAtual(),
            tokens_input: rota.tokensEntrada,
            tokens_output: rota.tokensSaida,
            created_by: user.id,
          })
          .select("id")
          .single();
        if (runErr || !run) return jsonResponse({ error: "Falha ao preparar a ação" }, 500, req);
        await authClient.from("chat_messages").insert({
          session_id: sessionId,
          role: "assistant",
          content: "Escolha o alvo e confirme a ação.",
          meta: {
            agente,
            agente_label: label,
            model: modeloEmUso(FEATURE_KEY),
            acao_run_id: run.id,
            operacao: rota.data.operacao,
          },
        });
        const saldo = await recordAndSaldo(
          adminClient,
          empresaId,
          user.id,
          run.id as string,
          rota.tokensEntrada,
          rota.tokensSaida,
          rota.attempts
        );
        return respondFinal(
          {
            sessionId,
            tipo: "acao",
            operacao: rota.data.operacao,
            runId: run.id,
            custoCreditos: 1,
            agentes: [{ agente, agente_label: label, motivo: rota.data.motivo }],
            saldo,
          },
          req,
          wantsStream
        );
      }

      // Run leve de consulta (spec 007, Fase 2b): âncora da timeline de raciocínio.
      // agent_type 'consulta' + running → executed → NÃO entra na fila 'pending_review'.
      // O id nasce aqui para a consulta começar sem esperar a gravação.
      const runId = crypto.randomUUID();
      let runGravado = false;
      fila.por(async () => {
        const { error } = await authClient.from("agent_runs").insert({
          id: runId,
          empresa_id: empresaId,
          agent_type: "consulta",
          status: "running",
          entity_type: agente,
          input: { message },
          model: modeloEmUso(FEATURE_KEY),
          release: releaseAtual(),
          tokens_input: rota.tokensEntrada,
          tokens_output: rota.tokensSaida,
          created_by: user.id,
        });
        runGravado = !error;
      });
      fila.por(() =>
        logAction(
          authClient,
          runId,
          "classificar_intencao",
          { message },
          { agente, modo, motivo: rota.data.motivo, via: rota.via }
        )
      );

      // 2) Investigar, redigir e conferir (SPEC 213). A resposta só sai depois de conferida.
      const turnoDeConsulta = {
        db: authClient,
        admin: adminClient,
        empresaId,
        agente,
        historico,
        message,
        focoProjeto,
        arquivos,
        sessionId,
        runId,
        runGravado: () => runGravado,
        fila,
        userId: user.id,
        meta: {
          agente,
          agente_label: AGENTE_LABEL[agente],
          motivo: rota.data.motivo,
          model: modeloEmUso(FEATURE_KEY),
        },
        rotaTok: { in: rota.tokensEntrada, out: rota.tokensSaida, calls: rota.attempts },
      };
      if (wantsStream) return streamConsulta(turnoDeConsulta, req);
      return jsonResponse(await responderConsulta(turnoDeConsulta), 200, req);
    } catch (e) {
      await fila.esperar();
      // Tipo fechado (SPEC 110): limite do provedor, fora do ar, tempo, saída inválida...
      // cada um com status e mensagem próprios; o texto bruto do erro não sai daqui.
      return await respostaDeErroIa(e, getCorsHeaders(req), "ai-chat");
    }
  })
);
