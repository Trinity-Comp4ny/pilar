// Converter lead ou proposta e convidar para o portal: o app prepara, a pessoa aprova na Pilar.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "../_shared/schemas.ts";
import type { DominioCadastro } from "./ferramenta-cadastro.ts";
import { type DescricaoFerramenta, resultadoErro, resultadoOk, type ResultadoFerramenta } from "./protocolo.ts";

const ANOTACOES = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const NADA_MUDOU = "Nada muda até a pessoa aprovar em Pendências, na Pilar. Não há confirmação pela conversa.";

export const FERRAMENTA_CONVERSAO: DescricaoFerramenta = {
  name: "preparar_conversao",
  title: "Preparar conversão de lead ou proposta",
  description: `Prepara transformar um lead em cliente ou uma proposta em projeto. Não tem volta. ${NADA_MUDOU}`,
  inputSchema: {
    type: "object",
    properties: {
      de: { type: "string", enum: ["lead", "proposta"] },
      id: { type: "string", format: "uuid" },
      chave_requisicao: { type: "string", format: "uuid" },
    },
    required: ["de", "id", "chave_requisicao"],
    additionalProperties: false,
  },
  annotations: ANOTACOES,
};

export const FERRAMENTA_CONVITE: DescricaoFerramenta = {
  name: "preparar_convite_portal",
  title: "Preparar convite para o portal do cliente",
  description: `Prepara o convite de acesso ao portal para um e-mail de um cliente. Use só o e-mail que o usuário informou. O convite só é enviado quando a pessoa aprovar. ${NADA_MUDOU}`,
  inputSchema: {
    type: "object",
    properties: {
      cliente_id: { type: "string", format: "uuid" },
      email: { type: "string", format: "email", maxLength: 200 },
      chave_requisicao: { type: "string", format: "uuid" },
    },
    required: ["cliente_id", "email", "chave_requisicao"],
    additionalProperties: false,
  },
  annotations: ANOTACOES,
};

const conversao = z
  .object({ de: z.enum(["lead", "proposta"]), id: z.string().uuid(), chave_requisicao: z.string().uuid() })
  .strict();
const convite = z
  .object({ cliente_id: z.string().uuid(), email: z.string().email().max(200), chave_requisicao: z.string().uuid() })
  .strict();

/** As ferramentas que cabem nas áreas que o app pode anunciar. */
export function ferramentasOperacao(anunciados: readonly DominioCadastro[]): DescricaoFerramenta[] {
  const clientes = anunciados.includes("clientes");
  return [
    ...(clientes || anunciados.includes("novos_projetos") ? [FERRAMENTA_CONVERSAO] : []),
    ...(clientes ? [FERRAMENTA_CONVITE] : []),
  ];
}

type Identidade = { empresaId: string; usuarioId: string; clientId: string | null; sessionId: string | null };

export async function executarOperacao(
  admin: SupabaseClient,
  identidade: Identidade,
  autorizados: readonly DominioCadastro[],
  nome: string,
  argumentos: unknown
): Promise<ResultadoFerramenta> {
  let pedido: { operacao: string; id: string; email: string | null; chave: string; dominio: DominioCadastro };
  if (nome === FERRAMENTA_CONVITE.name) {
    const d = convite.safeParse(argumentos);
    if (!d.success) return resultadoErro("Informe cliente_id, email e chave_requisicao, sem campos extras.");
    pedido = {
      operacao: "convidar_portal",
      id: d.data.cliente_id,
      email: d.data.email,
      chave: d.data.chave_requisicao,
      dominio: "clientes",
    };
  } else {
    const d = conversao.safeParse(argumentos);
    if (!d.success) return resultadoErro("Informe de (lead ou proposta), id e chave_requisicao, sem campos extras.");
    pedido = {
      operacao: `converter_${d.data.de}`,
      id: d.data.id,
      email: null,
      chave: d.data.chave_requisicao,
      dominio: d.data.de === "lead" ? "clientes" : "novos_projetos",
    };
  }
  if (!identidade.sessionId || !autorizados.includes(pedido.dominio)) {
    const area = pedido.dominio === "clientes" ? "Clientes" : "Novos projetos";
    return resultadoErro(
      `Ligue ${area} para este app na Pilar, em Configurações > Integrações > Apps de IA, e peça de novo. Nada mudou.`
    );
  }
  try {
    const { data, error } = await admin.rpc("mcp_operacao_preparar", {
      p_operacao: pedido.operacao,
      p_id: pedido.id,
      p_email: pedido.email,
      p_quem: {
        empresa_id: identidade.empresaId,
        usuario_id: identidade.usuarioId,
        client_id: identidade.clientId,
        chave_requisicao: pedido.chave,
      },
      p_session_id: identidade.sessionId,
    });
    if (error || !data || typeof data.id !== "string") {
      return resultadoErro(
        "Não foi possível preparar. Confira o UUID, se já não foi convertido e se o usuário pode fazer isso na Pilar."
      );
    }
    return resultadoOk({
      solicitacao_id: data.id,
      status: data.status,
      mudanca: data.mudanca,
      mensagem: data.status === "pending_review" ? NADA_MUDOU : "Este pedido já foi decidido.",
    });
  } catch {
    return resultadoErro("Não foi possível concluir. Tente novamente.");
  }
}
