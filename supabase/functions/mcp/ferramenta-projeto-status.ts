// Beta: status de projeto. Aplica só depois de confirmar_mudanca ou da aprovação na Pilar.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "../_shared/schemas.ts";
import { type DescricaoFerramenta, resultadoErro, resultadoOk, type ResultadoFerramenta } from "./protocolo.ts";

import { STATUS_PROJETO_ATIVO } from "../_shared/projeto-status-agentes.ts";
import { orientacao } from "./ferramenta-confirmar.ts";

const STATUS = [...STATUS_PROJETO_ATIVO, "Concluído"] as const;
export const FERRAMENTA_PROJETO_STATUS: DescricaoFerramenta = {
  name: "preparar_status_projeto",
  title: "Preparar mudança de status de projeto",
  description:
    "Prepara a mudança de status de um projeto ativo, inclusive concluir, sem alterar nada ainda. Informe o UUID retornado por buscar_projetos, o status de destino e uma chave UUID estável. Concluir também conclui as disciplinas. Não pausa nem cancela. Depois siga a orientação devolvida.",
  inputSchema: {
    type: "object",
    properties: {
      projeto_id: { type: "string", format: "uuid" },
      status_destino: { type: "string", enum: [...STATUS] },
      chave_requisicao: { type: "string", format: "uuid" },
    },
    required: ["projeto_id", "status_destino", "chave_requisicao"],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};
const entrada = z
  .object({
    projeto_id: z.string().uuid(),
    status_destino: z.enum(STATUS),
    chave_requisicao: z.string().uuid(),
  })
  .strict();
type Identidade = { empresaId: string; usuarioId: string; clientId: string | null; sessionId: string | null };
export async function permissaoProjetoAtiva(db: SupabaseClient, clientId: string | null): Promise<boolean> {
  if (!clientId || !z.string().uuid().safeParse(clientId).success) return false;
  try {
    const { data, error } = await db.rpc("mcp_projetos_permissao", { p_client_id: clientId }, { get: true });
    return !error && data === true;
  } catch {
    return false;
  }
}

export async function executarPreparacaoProjetoStatus(
  comoUsuario: SupabaseClient,
  admin: SupabaseClient,
  identidade: Identidade,
  argumentos: unknown
): Promise<ResultadoFerramenta> {
  if (
    !identidade.sessionId ||
    !z.string().uuid().safeParse(identidade.sessionId).success ||
    !(await permissaoProjetoAtiva(comoUsuario, identidade.clientId))
  )
    return resultadoErro("Autorize a preparação de projetos na Pilar.");
  const validado = entrada.safeParse(argumentos);
  if (!validado.success)
    return resultadoErro(
      "Informe UUID do projeto, status de destino permitido e chave UUID. Campos extras não são aceitos."
    );
  try {
    const { data, error } = await admin.rpc("mcp_projetos_preparar", {
      p_rascunho: {
        ...validado.data,
        empresa_id: identidade.empresaId,
        usuario_id: identidade.usuarioId,
        client_id: identidade.clientId,
      },
      p_session_id: identidade.sessionId,
    });
    if (error || !data || typeof data.id !== "string" || typeof data.status !== "string")
      return resultadoErro("Não foi possível preparar esta mudança. Confira o projeto e as autorizações.");
    return resultadoOk({
      solicitacao_id: data.id,
      tipo: "projeto",
      status: data.status,
      mudancas: [{ projeto: data.projeto_nome, de: data.status_anterior, para: data.status_destino }],
      ...(data.status_destino === "Concluído" ? { aviso: "Concluir também conclui as disciplinas do projeto." } : {}),
      mensagem: orientacao(data.status, data.pode_confirmar_na_conversa === true),
    });
  } catch {
    return resultadoErro("Não foi possível preparar esta mudança. Tente de novo.");
  }
}
