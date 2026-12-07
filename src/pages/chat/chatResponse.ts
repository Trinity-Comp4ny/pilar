import type { AgenteMeta, Entidade, DraftCampos, Saldo } from "./useChat";

export type ChatResponse =
  | {
      sessionId: string;
      tipo: "resposta";
      resposta: string;
      sugerir?: string;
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
      tipo: "acao";
      operacao: string;
      runId: string;
      custoCreditos: number;
      agentes: AgenteMeta[];
      saldo?: Saldo | null;
    };
