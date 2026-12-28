// Criar e editar uma tarefa (título, prazo, responsável). Só prepara; aplica em confirmar_mudanca.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "../_shared/schemas.ts";
import { permissaoTarefaAtiva } from "./ferramenta-tarefa-status.ts";
import { type DescricaoFerramenta, resultadoErro, resultadoOk, type ResultadoFerramenta } from "./protocolo.ts";

const campos = {
  titulo: { type: "string", minLength: 1, maxLength: 200 },
  prazo: { type: ["string", "null"], format: "date", description: "AAAA-MM-DD; null tira o prazo." },
  responsavel: {
    type: ["string", "null"],
    description: "Nome da pessoa do escritório, como o usuário disse; null tira o responsável.",
  },
  chave_requisicao: { type: "string", format: "uuid" },
};
const anotacoes = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const DEPOIS =
  " Nada é gravado ainda: mostre ao usuário o que vai mudar, pergunte e só então use confirmar_mudanca com tipo edicao_tarefa.";

export const FERRAMENTA_NOVA_TAREFA: DescricaoFerramenta = {
  name: "preparar_nova_tarefa",
  title: "Preparar nova tarefa",
  description: "Prepara a criação de uma tarefa num projeto ativo. Use buscar_projetos para o UUID." + DEPOIS,
  inputSchema: {
    type: "object",
    properties: { projeto_id: { type: "string", format: "uuid" }, ...campos },
    required: ["projeto_id", "titulo", "chave_requisicao"],
    additionalProperties: false,
  },
  annotations: anotacoes,
};

export const FERRAMENTA_EDITAR_TAREFA: DescricaoFerramenta = {
  name: "preparar_edicao_tarefa",
  title: "Preparar edição de tarefa",
  description:
    "Prepara a mudança de título, prazo ou responsável de uma tarefa. Mande só o que muda. Use buscar_tarefas_projeto para o UUID. Status é em preparar_status_tarefa." +
    DEPOIS,
  inputSchema: {
    type: "object",
    properties: { tarefa_id: { type: "string", format: "uuid" }, ...campos },
    required: ["tarefa_id", "chave_requisicao"],
    additionalProperties: false,
  },
  annotations: anotacoes,
};

const comum = {
  titulo: z.string().trim().min(1).max(200),
  prazo: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  responsavel: z.string().trim().min(1).max(120).nullable(),
  chave_requisicao: z.string().uuid(),
};
const nova = z
  .object({
    projeto_id: z.string().uuid(),
    titulo: comum.titulo,
    prazo: comum.prazo.optional(),
    responsavel: comum.responsavel.optional(),
    chave_requisicao: comum.chave_requisicao,
  })
  .strict();
const edicao = z
  .object({
    tarefa_id: z.string().uuid(),
    titulo: comum.titulo.optional(),
    prazo: comum.prazo.optional(),
    responsavel: comum.responsavel.optional(),
    chave_requisicao: comum.chave_requisicao,
  })
  .strict()
  .refine((v) => v.titulo !== undefined || v.prazo !== undefined || v.responsavel !== undefined);

type Identidade = { empresaId: string; usuarioId: string; clientId: string | null; sessionId: string | null };

export async function executarPreparacaoEdicaoTarefa(
  comoUsuario: SupabaseClient,
  admin: SupabaseClient,
  identidade: Identidade,
  nome: string,
  argumentos: unknown
): Promise<ResultadoFerramenta> {
  if (!identidade.sessionId || !(await permissaoTarefaAtiva(comoUsuario, identidade.clientId))) {
    return resultadoErro("Autorize separadamente a preparação de tarefas na Pilar.");
  }
  const validado = (nome === FERRAMENTA_NOVA_TAREFA.name ? nova : edicao).safeParse(argumentos);
  if (!validado.success) {
    return resultadoErro("Informe o UUID, o que muda (título, prazo AAAA-MM-DD ou responsável) e a chave UUID.");
  }
  try {
    const { data, error } = await admin.rpc("mcp_tarefa_edicao_preparar", {
      p_rascunho: {
        ...validado.data,
        empresa_id: identidade.empresaId,
        usuario_id: identidade.usuarioId,
        client_id: identidade.clientId,
      },
      p_session_id: identidade.sessionId,
    });
    if (!error && data?.status === "responsavel_indefinido") {
      const opcoes = (data.opcoes ?? []) as string[];
      return resultadoErro(
        opcoes.length
          ? `Há mais de uma pessoa com esse nome: ${opcoes.join(", ")}. Pergunte qual.`
          : "Não encontrei essa pessoa no escritório. Confira o nome com o usuário."
      );
    }
    if (error || !data || typeof data.id !== "string") {
      return resultadoErro("Não foi possível preparar esta tarefa. Confira o projeto e as autorizações.");
    }
    return resultadoOk({
      solicitacao_id: data.id,
      tipo: "edicao_tarefa",
      status: data.status,
      mudanca: data.mudanca,
      mensagem:
        data.status !== "pending_review"
          ? "Este pedido já foi decidido."
          : data.pode_confirmar_na_conversa === true
            ? "Mostre o que vai mudar e pergunte. Com o sim, chame confirmar_mudanca."
            : "O limite de mudanças em poucos minutos foi atingido. Nada mudou; tente daqui a alguns minutos.",
    });
  } catch {
    return resultadoErro("Não foi possível preparar esta tarefa. Tente novamente.");
  }
}
