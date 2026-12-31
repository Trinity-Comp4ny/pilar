import { callGeminiStructured } from "../_shared/ai-client.ts";
import { corpoErroIa, ehFalhaNossa } from "../_shared/ai-erros.ts";
import type { AiSaldo } from "../_shared/ai-client.ts";
import { captureException } from "../_shared/sentry.ts";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { comContexto } from "./contexto.ts";
import { type Completar, paraCompletar } from "./conferencia.ts";
import { ESCREVENDO, fontesUsadas, quemAssumiu, AJUSTANDO, CONFERINDO } from "./etapas.ts";
import type { FilaDeGravacao } from "./fila.ts";
import { hojeBR } from "./ferramentas.ts";
import { instrucaoDeResposta, type Observacao } from "./investigar.ts";
import { buscarDados, type PedidoConsulta, prepararConsulta, registrar } from "./preparar.ts";
import { type Conferencia, comCorrecoes, promptRevisor, responderConferido, RevisaoSchema } from "./redacao.ts";
import { logAction, recordAndSaldo, respostaPrompt, sseEvent, sseHeaders } from "./resposta.ts";
import { FEATURE_KEY, RespostaSchema } from "./schemas.ts";

export type ChatMeta = {
  agente: string;
  agente_label: string;
  motivo: string;
  model: string;
  ferramentas?: string[];
  conferencia?: Conferencia["situacao"];
  /** De onde saíram os números, como a pessoa chama ("projetos", "lançamentos financeiros"). */
  fontes?: string[];
};

export type TurnoDeConsulta = PedidoConsulta & {
  admin: SupabaseClient;
  userId: string;
  fila: FilaDeGravacao;
  runGravado: () => boolean;
  meta: ChatMeta;
  rotaTok: { in: number; out: number; calls: number };
};

type RespostaDaConsulta = {
  sessionId: string;
  tipo: "resposta";
  resposta: string;
  /** Linha gravada no histórico: é nela que o voto e o "responder de novo" mexem. */
  mensagemId: string;
  /** Dados que faltaram na conta e que a pessoa pode preencher na conversa. */
  completar?: Completar[];
  agentes: ChatMeta[];
  saldo: AiSaldo | null;
};

/**
 * Turno de consulta inteiro (SPEC 213): investiga, redige, confere, grava e debita. A resposta só
 * existe depois de conferida, por isso não sai palavra a palavra: número errado na tela não volta atrás.
 */
export async function responderConsulta(
  o: TurnoDeConsulta,
  /** Chamado assim que a resposta passa na conferência, antes das gravações. */
  aoResponder?: (resposta: string) => void
): Promise<RespostaDaConsulta> {
  const uso = { in: o.rotaTok.in, out: o.rotaTok.out, calls: o.rotaTok.calls };
  const somarUso = (u: { tokensEntrada: number; tokensSaida: number }, chamadas: number) => {
    uso.in += u.tokensEntrada;
    uso.out += u.tokensSaida;
    uso.calls += chamadas;
  };
  const base = { empresaId: o.empresaId, tipo: FEATURE_KEY, conversationId: o.sessionId };

  const preparo = await prepararConsulta(o);
  somarUso(preparo.uso, preparo.uso.chamadas);

  const pedido = (obs: Observacao[]) => comContexto(o.historico, o.message, instrucaoDeResposta(obs, o.focoProjeto));
  const { resposta, observacoes, conferencia } = await responderConferido({
    pergunta: `${o.message}\n${o.focoProjeto}`,
    hoje: hojeBR(),
    observacoes: preparo.observacoes,
    redigir: async (obs, correcao) => {
      o.aoEtapa?.(correcao ? AJUSTANDO : ESCREVENDO);
      const r = await callGeminiStructured(
        {
          ...base,
          systemPrompt: respostaPrompt(o.agente),
          userMessage: correcao ? comCorrecoes(pedido(obs), correcao.resposta, correcao.problemas) : pedido(obs),
        },
        RespostaSchema
      );
      somarUso(r, r.attempts);
      return r.data.resposta;
    },
    revisar: async (obs, texto) => {
      o.aoEtapa?.(CONFERINDO);
      const r = await callGeminiStructured(
        {
          ...base,
          systemPrompt: promptRevisor(),
          userMessage: `${pedido(obs)}\n\nResposta a revisar:\n"""\n${texto}\n"""`,
        },
        RevisaoSchema,
        { maxRetries: 1 }
      );
      somarUso(r, r.attempts);
      return r.data;
    },
    buscarMais: async (falta, jaFeitas) => {
      const r = await buscarDados(o, { pedido: falta, jaFeitas });
      somarUso(r.uso, r.uso.chamadas);
      return r.observacoes;
    },
  });

  aoResponder?.(resposta);

  const usadas = [...new Set(observacoes.filter((x) => !x.erro).map((x) => x.ferramenta))];
  const fontes = fontesUsadas(observacoes);
  const mensagemId = crypto.randomUUID();
  const meta: ChatMeta = {
    ...o.meta,
    ...(usadas.length > 0 && { ferramentas: usadas }),
    ...(fontes.length > 0 && { fontes }),
    conferencia: conferencia.situacao,
  };
  registrar(
    o,
    "conferir_resposta",
    { revisor: conferencia.revisor },
    { situacao: conferencia.situacao, problemas: conferencia.problemas }
  );
  await o.fila.esperar();
  // Run que não gravou não pode ir no débito: a chave estrangeira derrubaria a cobrança.
  const runId = o.runGravado() ? o.runId : undefined;

  const [saldo] = await Promise.all([
    recordAndSaldo(o.admin, o.empresaId, o.userId, runId, uso.in, uso.out, uso.calls),
    o.db.from("chat_messages").insert({
      id: mensagemId,
      session_id: o.sessionId,
      role: "assistant",
      content: resposta,
      meta,
      tokens_input: uso.in,
      tokens_output: uso.out,
    }),
    logAction(o.db, runId, "gerar_resposta", undefined, { chars: resposta.length }),
  ]);
  if (runId) {
    await o.db
      .from("agent_runs")
      .update({ status: "executed", result: { resposta_len: resposta.length, conferencia: conferencia.situacao } })
      .eq("id", runId);
  }
  const completar = paraCompletar(resposta, observacoes);
  return {
    sessionId: o.sessionId,
    tipo: "resposta",
    resposta,
    mensagemId,
    ...(completar.length > 0 && { completar }),
    agentes: [meta],
    saldo,
  };
}

/** O mesmo turno por SSE: a conexão abre na hora e o texto sai inteiro quando passa na conferência. */
export function streamConsulta(o: TurnoDeConsulta, req: Request): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      // Quem fechou a tela no meio não derruba o turno: a resposta ainda entra no histórico.
      let aberto = true;
      const emit = (event: string, data: unknown) => {
        if (!aberto) return;
        try {
          controller.enqueue(encoder.encode(sseEvent(event, data)));
        } catch {
          aberto = false;
        }
      };
      const aoEtapa = (texto: string) => emit("etapa", { texto, agente: o.agente, sessionId: o.sessionId });
      try {
        aoEtapa(quemAssumiu(o.agente));
        emit("final", await responderConsulta({ ...o, aoEtapa }, (text) => emit("token", { text })));
      } catch (e) {
        const corpo = corpoErroIa(e);
        console.error(`[ai-chat stream] ${corpo.tipo}`, e);
        if (ehFalhaNossa(corpo.tipo)) {
          await captureException(e, { fn: "ai-chat", tags: { tipo_erro_ia: corpo.tipo } });
        }
        // Mensagem do tipo (SPEC 110), nunca o texto bruto do erro.
        emit("error", corpo);
      } finally {
        await o.fila.esperar();
        try {
          controller.close();
        } catch {
          // já fechada do outro lado
        }
      }
    },
  });
  return new Response(stream, { headers: sseHeaders(req) });
}
