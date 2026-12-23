// Task-status MCP adapter. This only prepares a draft; humans approve in Pilar.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "../_shared/schemas.ts";
import { type DescricaoFerramenta, resultadoErro, resultadoOk, type ResultadoFerramenta } from "./protocolo.ts";

const ESTADOS = ["a_fazer", "fazendo", "concluida"] as const;
export const FERRAMENTA_TAREFA_STATUS: DescricaoFerramenta = {
  name: "preparar_status_tarefa",
  title: "Preparar mudança de status de tarefa",
  description:
    "Prepara para aprovação humana a mudança de status de uma tarefa pertencente a projeto ativo. Primeiro use buscar_tarefas_projeto e informe o UUID exato. O projeto e a tarefa só mudam após aprovação na Pilar; exige autorização separada de tarefas.",
  inputSchema: {
    type: "object",
    properties: {
      tarefa_id: { type: "string", format: "uuid" },
      status_destino: { type: "string", enum: [...ESTADOS] },
      chave_requisicao: { type: "string", format: "uuid" },
    },
    required: ["tarefa_id", "status_destino", "chave_requisicao"],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};

const entrada = z
  .object({
    tarefa_id: z.string().uuid(),
    status_destino: z.enum(ESTADOS),
    chave_requisicao: z.string().uuid(),
  })
  .strict();

type Identidade = { empresaId: string; usuarioId: string; clientId: string | null; sessionId: string | null };

export async function permissaoTarefaAtiva(db: SupabaseClient, clientId: string | null): Promise<boolean> {
  if (!clientId || !z.string().uuid().safeParse(clientId).success) return false;
  try {
    const { data, error } = await db.rpc("mcp_tarefas_permissao", { p_client_id: clientId }, { get: true });
    return !error && data === true;
  } catch {
    return false;
  }
}

export async function executarPreparacaoTarefaStatus(
  comoUsuario: SupabaseClient,
  admin: SupabaseClient,
  identidade: Identidade,
  argumentos: unknown
): Promise<ResultadoFerramenta> {
  if (
    !identidade.sessionId ||
    !z.string().uuid().safeParse(identidade.sessionId).success ||
    !(await permissaoTarefaAtiva(comoUsuario, identidade.clientId))
  ) {
    return resultadoErro("Autorize separadamente a preparação de tarefas na Pilar.");
  }
  const validado = entrada.safeParse(argumentos);
  if (!validado.success) {
    return resultadoErro("Informe UUID da tarefa, status permitido e chave UUID, sem campos extras.");
  }
  try {
    const { data, error } = await admin.rpc("mcp_tarefas_preparar", {
      p_rascunho: {
        ...validado.data,
        empresa_id: identidade.empresaId,
        usuario_id: identidade.usuarioId,
        client_id: identidade.clientId,
      },
      p_session_id: identidade.sessionId,
    });
    if (
      error ||
      !data ||
      typeof data.id !== "string" ||
      !["pending_review", "executed", "rejected"].includes(data.status)
    ) {
      return resultadoErro("Não foi possível preparar esta tarefa. Confira vínculo, sessão e autorizações.");
    }
    return resultadoOk({
      solicitacao_id: data.id,
      status: data.status,
      mensagem:
        data.status === "pending_review"
          ? "Pedido pendente de revisão humana na Pilar. A tarefa continua inalterada."
          : data.status === "executed"
            ? "Solicitação já aprovada anteriormente. Consulte a tarefa na Pilar."
            : "Solicitação já rejeitada anteriormente. Nenhuma nova mudança foi preparada.",
    });
  } catch {
    return resultadoErro("Não foi possível preparar esta tarefa. Tente novamente.");
  }
}
