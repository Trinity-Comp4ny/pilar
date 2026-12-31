import type { Completar } from "./completar";
import type { AgenteMeta, Entidade, DraftCampos, Saldo } from "./useChat";

export type ChatResponse =
  | {
      sessionId: string;
      tipo: "resposta";
      resposta: string;
      mensagemId?: string;
      sugerir?: string;
      completar?: Completar[];
      agentes: AgenteMeta[];
      saldo?: Saldo | null;
    }
  | {
      sessionId: string;
      tipo: "draft";
      runId: string;
      entidade: Entidade;
      campos: DraftCampos;
      custoCreditos: number;
      agentes: AgenteMeta[];
      saldo?: Saldo | null;
    }
  | {
      sessionId: string;
      tipo: "cadastro";
      runId: string;
      custoCreditos: number;
      agentes: AgenteMeta[];
      saldo?: Saldo | null;
    }
  | {
      sessionId: string;
      tipo: "acao";
      operacao: string;
      runId: string;
      custoCreditos: number;
      agentes: AgenteMeta[];
      saldo?: Saldo | null;
    };

/** O que acompanha o texto de uma resposta de consulta. */
export const extras = (r: Extract<ChatResponse, { tipo: "resposta" }>) => ({
  agentes: r.agentes,
  mensagemId: r.mensagemId,
  sugerir: r.sugerir,
  completar: r.completar,
});
