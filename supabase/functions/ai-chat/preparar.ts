// Prepara os dados da consulta (SPEC 147 e 213): investigação com ferramentas e, se ela falhar ou
// estiver desligada (AI_CHAT_FERRAMENTAS=0), os coletores agregados de sempre.

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { callGeminiStructured } from "../_shared/ai-client.ts";
import { type Arquivo, FERRAMENTA_ARQUIVO, lerArquivos } from "./arquivo.ts";
import { captureException } from "../_shared/sentry.ts";
import { coletarDados } from "./coleta.ts";
import { textoDaConsulta } from "./etapas.ts";
import type { FilaDeGravacao } from "./fila.ts";
import { catalogoDoPlanejador, FERRAMENTA_POR_NOME, FERRAMENTAS } from "./ferramentas.ts";
import { investigar, mensagemPlanejador, type Observacao, PassoSchema, promptPlanejador } from "./investigar.ts";
import { logAction } from "./resposta.ts";
import { type Agente, FEATURE_KEY } from "./schemas.ts";

export type UsoIa = { tokensEntrada: number; tokensSaida: number; chamadas: number };

export type PedidoConsulta = {
  db: SupabaseClient;
  empresaId: string;
  agente: Agente;
  historico: string;
  message: string;
  focoProjeto: string;
  sessionId: string;
  runId?: string;
  /** Conteúdo dos arquivos da conversa (não é gravado). */
  arquivos?: Arquivo[];
  /** Passos da timeline entram aqui, sem segurar a resposta. */
  fila?: FilaDeGravacao;
  /** O que está sendo feito agora, para a tela mostrar enquanto a pessoa espera. */
  aoEtapa?: (texto: string) => void;
};

const ferramentasLigadas = () => Deno.env.get("AI_CHAT_FERRAMENTAS") !== "0";

function resumoDoResultado(obs: Observacao): Record<string, unknown> {
  if (obs.erro) return { erro: obs.erro };
  const r = obs.resultado as { total?: unknown; mostrando?: unknown; lacunas?: { quantidade: number }[] } | null;
  return {
    total: r?.total ?? null,
    mostrando: r?.mostrando ?? null,
    ...(r?.lacunas?.length ? { lacunas: r.lacunas.map((l) => l.quantidade) } : {}),
  };
}

export function registrar(
  o: Pick<PedidoConsulta, "db" | "runId" | "fila">,
  passo: string,
  args?: Record<string, unknown>,
  resultado?: Record<string, unknown>
): void {
  o.fila?.por(() => logAction(o.db, o.runId, passo, args, resultado));
}

/** Uma investigação. `extra` é o que o revisor disse que faltou, na segunda passada. */
export async function buscarDados(
  o: PedidoConsulta,
  extra?: { pedido: string; jaFeitas: Observacao[] }
): Promise<{ observacoes: Observacao[]; uso: UsoIa }> {
  const planilha = o.arquivos?.some((a) => a.formato === "tabela");
  const ferramentas = planilha ? [FERRAMENTA_ARQUIVO, ...FERRAMENTAS] : FERRAMENTAS;
  return await investigar({
    ferramentas: planilha ? new Map(ferramentas.map((f) => [f.nome, f])) : FERRAMENTA_POR_NOME,
    ctx: { db: o.db, empresaId: o.empresaId, pergunta: o.message, arquivos: o.arquivos },
    jaFeitas: extra?.jaFeitas ?? lerArquivos(o.arquivos ?? [], o.message),
    maxPassos: extra ? 2 : undefined,
    planejar: (observacoes, passo) =>
      callGeminiStructured(
        {
          systemPrompt: promptPlanejador(ferramentas, catalogoDoPlanejador(o.agente)),
          userMessage: mensagemPlanejador({
            historico: o.historico,
            message: o.message,
            focoProjeto: o.focoProjeto,
            observacoes,
            passo,
            pedidoExtra: extra?.pedido,
          }),
          empresaId: o.empresaId,
          tipo: FEATURE_KEY,
          conversationId: o.sessionId,
        },
        PassoSchema,
        { semRaciocinio: true, maxRetries: 1 }
      ),
    aoConsultar: (chamadas) => {
      const texto = textoDaConsulta(chamadas);
      if (texto) o.aoEtapa?.(texto);
    },
    aoObservar: (obs) => registrar(o, `ferramenta_${obs.ferramenta}`, obs.args, resumoDoResultado(obs)),
  });
}

export async function prepararConsulta(o: PedidoConsulta): Promise<{ observacoes: Observacao[]; uso: UsoIa }> {
  // O arquivo já é dado: entra antes das consultas e vale mesmo que elas falhem.
  const lidos = lerArquivos(o.arquivos ?? [], o.message);
  if (ferramentasLigadas()) {
    try {
      const inv = await buscarDados(o);
      // Se toda consulta falhou por erro, melhor cair nos coletores do que responder sem dado nenhum.
      // Falta de acesso não é falha: a resposta precisa dizer isso.
      const util = inv.observacoes.some((obs) => !obs.erro || obs.erro.startsWith("SEM ACESSO"));
      if (inv.observacoes.length === 0 || util) return { observacoes: [...lidos, ...inv.observacoes], uso: inv.uso };
    } catch (e) {
      await captureException(e, { fn: "ai-chat", tags: { etapa: "investigar", empresa_id: o.empresaId } });
    }
  }

  const dados = await coletarDados(o.agente, o.db, o.empresaId);
  registrar(o, `consultar_${o.agente}`, { fonte: o.agente }, { chaves: Object.keys(dados) });
  return {
    observacoes: [...lidos, { ferramenta: "resumo_da_area", args: { area: o.agente }, resultado: dados }],
    uso: { tokensEntrada: 0, tokensSaida: 0, chamadas: 0 },
  };
}
