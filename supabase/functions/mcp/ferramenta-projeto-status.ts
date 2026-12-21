// Beta de preparação: apenas status de projetos ativos e revisão humana.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "../_shared/schemas.ts";
import { type DescricaoFerramenta, resultadoErro, resultadoOk, type ResultadoFerramenta } from "./protocolo.ts";

import { STATUS_PROJETO_ATIVO as STATUS } from "../_shared/projeto-status-agentes.ts";
export const FERRAMENTA_PROJETO_STATUS: DescricaoFerramenta = {
  name: "preparar_status_projeto",
  title: "Preparar mudança de status de projeto",
  description:
    "Prepara para aprovação humana uma mudança de status de projeto ativo. Informe o UUID retornado por buscar_projetos, o status de destino e uma chave UUID estável para repetir a solicitação. Não altera o projeto diretamente, nem conclui, pausa, cancela ou altera disciplinas.",
  inputSchema: {
    type: "object",
    properties: {
      projeto_id: { type: "string", format: "uuid" },
      status_destino: { type: "string", enum: STATUS },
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
      "Informe UUID do projeto, status de destino ativo e chave UUID. Campos extras não são aceitos."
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
      status: data.status,
      mensagem:
        "Solicitação de status pronta para revisão humana na Pilar. Nenhuma alteração direta no projeto ou nas disciplinas.",
    });
  } catch {
    return resultadoErro("Não foi possível preparar esta mudança. Tente de novo.");
  }
}
