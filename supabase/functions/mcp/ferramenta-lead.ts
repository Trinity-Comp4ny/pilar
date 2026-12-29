// Criar um lead e mudar a etapa dele. Só prepara; aplica em confirmar_mudanca.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "../_shared/schemas.ts";
import { type DescricaoFerramenta, resultadoErro, resultadoOk, type ResultadoFerramenta } from "./protocolo.ts";

const anotacoes = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const texto = { type: "string", minLength: 1, maxLength: 200 };
const DEPOIS =
  " Nada é gravado ainda: mostre ao usuário o que vai mudar, pergunte e só então use confirmar_mudanca com tipo lead." +
  " Ganho, Perdido e valor do lead são feitos na Pilar.";

export const FERRAMENTA_NOVO_LEAD: DescricaoFerramenta = {
  name: "preparar_novo_lead",
  title: "Preparar novo lead",
  description:
    "Prepara a criação de um lead no funil. Antes, use buscar_leads para não duplicar. Sem etapa, entra na primeira." +
    DEPOIS,
  inputSchema: {
    type: "object",
    properties: {
      nome: texto,
      empresa: texto,
      email: texto,
      telefone: texto,
      origem: texto,
      etapa: texto,
      chave_requisicao: { type: "string", format: "uuid" },
    },
    required: ["nome", "chave_requisicao"],
    additionalProperties: false,
  },
  annotations: anotacoes,
};

export const FERRAMENTA_ETAPA_LEAD: DescricaoFerramenta = {
  name: "preparar_etapa_lead",
  title: "Preparar mudança de etapa de lead",
  description: "Prepara a mudança de etapa de um lead no funil. Use buscar_leads para o UUID." + DEPOIS,
  inputSchema: {
    type: "object",
    properties: {
      lead_id: { type: "string", format: "uuid" },
      etapa: texto,
      chave_requisicao: { type: "string", format: "uuid" },
    },
    required: ["lead_id", "etapa", "chave_requisicao"],
    additionalProperties: false,
  },
  annotations: anotacoes,
};

const curto = z.string().trim().min(1).max(200);
const novo = z
  .object({
    nome: curto,
    empresa: curto.optional(),
    email: curto.optional(),
    telefone: curto.optional(),
    origem: curto.optional(),
    etapa: curto.optional(),
    chave_requisicao: z.string().uuid(),
  })
  .strict();
const mudanca = z.object({ lead_id: z.string().uuid(), etapa: curto, chave_requisicao: z.string().uuid() }).strict();

type Identidade = { empresaId: string; usuarioId: string; clientId: string | null; sessionId: string | null };

export async function permissaoLeadAtiva(db: SupabaseClient, clientId: string | null): Promise<boolean> {
  if (!clientId || !z.string().uuid().safeParse(clientId).success) return false;
  try {
    const { data, error } = await db.rpc("mcp_leads_permissao", { p_client_id: clientId }, { get: true });
    return !error && data === true;
  } catch {
    return false;
  }
}

/** Os nomes que o usuário usa viram as colunas do lead. */
function rascunho(nome: string, argumentos: unknown): Record<string, unknown> | null {
  if (nome !== FERRAMENTA_NOVO_LEAD.name) {
    const validado = mudanca.safeParse(argumentos);
    return validado.success ? validado.data : null;
  }
  const validado = novo.safeParse(argumentos);
  if (!validado.success) return null;
  const { empresa, telefone, ...resto } = validado.data;
  return { ...resto, ...(empresa && { empresa_lead: empresa }), ...(telefone && { contato: telefone }) };
}

export async function executarPreparacaoLead(
  comoUsuario: SupabaseClient,
  admin: SupabaseClient,
  identidade: Identidade,
  nome: string,
  argumentos: unknown
): Promise<ResultadoFerramenta> {
  if (!identidade.sessionId || !(await permissaoLeadAtiva(comoUsuario, identidade.clientId))) {
    return resultadoErro("Autorize separadamente os leads na Pilar.");
  }
  const pedido = rascunho(nome, argumentos);
  if (!pedido) return resultadoErro("Informe o nome (ou o UUID do lead e a etapa) e a chave UUID, sem campos extras.");
  try {
    const { data, error } = await admin.rpc("mcp_lead_preparar", {
      p_rascunho: {
        ...pedido,
        empresa_id: identidade.empresaId,
        usuario_id: identidade.usuarioId,
        client_id: identidade.clientId,
      },
      p_session_id: identidade.sessionId,
    });
    if (!error && data?.status === "etapa_indefinida") {
      const opcoes = (data.opcoes ?? []) as string[];
      return resultadoErro(
        `Não achei uma etapa única com esse nome. Pergunte qual: ${opcoes.join(", ")}. Ganho e Perdido são feitos na Pilar.`
      );
    }
    if (error || !data || typeof data.id !== "string") {
      return resultadoErro("Não foi possível preparar. Confira se o lead está aberto no funil e a autorização.");
    }
    return resultadoOk({
      solicitacao_id: data.id,
      tipo: "lead",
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
    return resultadoErro("Não foi possível preparar. Tente novamente.");
  }
}
