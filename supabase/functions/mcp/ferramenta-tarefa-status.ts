// Task-status MCP adapter. Prepares the change; it is applied by confirmar_mudanca or in Pilar.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "../_shared/schemas.ts";
import { orientacao } from "./ferramenta-confirmar.ts";
import { type DescricaoFerramenta, resultadoErro, resultadoOk, type ResultadoFerramenta } from "./protocolo.ts";

const ESTADOS = ["a_fazer", "fazendo", "concluida"] as const;
export const FERRAMENTA_TAREFA_STATUS: DescricaoFerramenta = {
  name: "preparar_status_tarefa",
  title: "Preparar mudança de status de tarefas",
  description:
    "Prepara a mudança de status de uma ou várias tarefas (até 50) de projetos ativos, sem alterar nada ainda. Use buscar_tarefas_projeto para obter os UUIDs exatos. Depois siga a orientação devolvida: confirmar na conversa (até 5 mudanças) ou aprovar na Pilar.",
  inputSchema: {
    type: "object",
    properties: {
      tarefa_ids: { type: "array", items: { type: "string", format: "uuid" }, minItems: 1, maxItems: 50 },
      status_destino: { type: "string", enum: [...ESTADOS] },
      chave_requisicao: { type: "string", format: "uuid" },
    },
    required: ["tarefa_ids", "status_destino", "chave_requisicao"],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};

const entrada = z
  .object({
    tarefa_ids: z.array(z.string().uuid()).min(1).max(50),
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
    return resultadoErro("Informe os UUIDs das tarefas, status permitido e chave UUID, sem campos extras.");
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
    const itens = Array.isArray(data.itens) ? data.itens : [];
    return resultadoOk({
      solicitacao_id: data.id,
      tipo: "tarefa",
      status: data.status,
      mudancas: itens.map((i: Record<string, unknown>) => ({
        tarefa: i.titulo,
        de: i.status_anterior,
        para: data.status_destino,
      })),
      mensagem: orientacao(data.status, data.pode_confirmar_na_conversa === true),
    });
  } catch {
    return resultadoErro("Não foi possível preparar esta tarefa. Tente novamente.");
  }
}
