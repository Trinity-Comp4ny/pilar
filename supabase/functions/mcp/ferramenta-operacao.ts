// Converter lead ou proposta, convidar para o portal e cadastrar pessoa: o app prepara, a pessoa aprova na Pilar.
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

export const FERRAMENTA_PESSOA: DescricaoFerramenta = {
  name: "preparar_pessoa",
  title: "Preparar cadastro de pessoa",
  description: `Prepara o cadastro de uma pessoa da equipe. Exige nome, sobrenome e e-mail; use só o que o usuário informou. Não peça CPF nem PIS: preenchem-se na tela. ${NADA_MUDOU}`,
  inputSchema: {
    type: "object",
    properties: {
      primeiro_nome: { type: "string", maxLength: 150 },
      sobrenome: { type: "string", maxLength: 150 },
      email: { type: "string", format: "email", maxLength: 200 },
      cargo: { type: "string", maxLength: 150 },
      telefone: { type: "string", maxLength: 40 },
      tipo_contrato: { type: "string", maxLength: 40, description: "PJ, CLT ou estagio" },
      salario_fixo: { type: "number", minimum: 0 },
      valor_m2: { type: "number", minimum: 0 },
      cnpj: { type: "string", maxLength: 20 },
      razao_social: { type: "string", maxLength: 200 },
      chave_requisicao: { type: "string", format: "uuid" },
    },
    required: ["primeiro_nome", "sobrenome", "email", "chave_requisicao"],
    additionalProperties: false,
  },
  annotations: ANOTACOES,
};

const curto = (max: number) => z.string().trim().min(1).max(max);
const pessoa = z
  .object({
    primeiro_nome: curto(150),
    sobrenome: curto(150),
    email: z.string().email().max(200),
    cargo: curto(150).optional(),
    telefone: curto(40).optional(),
    tipo_contrato: curto(40).optional(),
    salario_fixo: z.number().nonnegative().max(1_000_000_000).optional(),
    valor_m2: z.number().nonnegative().max(1_000_000_000).optional(),
    cnpj: curto(20).optional(),
    razao_social: curto(200).optional(),
    chave_requisicao: z.string().uuid(),
  })
  .strict();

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
    ...(anunciados.includes("pessoas") ? [FERRAMENTA_PESSOA] : []),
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
  if (nome === FERRAMENTA_PESSOA.name) return prepararPessoa(admin, identidade, autorizados, argumentos);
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
  return chamar(admin, identidade, "mcp_operacao_preparar", pedido.chave, {
    p_operacao: pedido.operacao,
    p_id: pedido.id,
    p_email: pedido.email,
  });
}

async function prepararPessoa(
  admin: SupabaseClient,
  identidade: Identidade,
  autorizados: readonly DominioCadastro[],
  argumentos: unknown
): Promise<ResultadoFerramenta> {
  const d = pessoa.safeParse(argumentos);
  if (!d.success) {
    return resultadoErro("Informe primeiro_nome, sobrenome, email e chave_requisicao, sem CPF, PIS ou campos extras.");
  }
  if (!identidade.sessionId || !autorizados.includes("pessoas")) {
    return resultadoErro(
      "Ligue Pessoas para este app na Pilar, em Configurações > Integrações > Apps de IA, e peça de novo. Nada mudou."
    );
  }
  const { chave_requisicao, ...dados } = d.data;
  return chamar(admin, identidade, "mcp_operacao_preparar_pessoa", chave_requisicao, { p_dados: dados });
}

async function chamar(
  admin: SupabaseClient,
  identidade: Identidade,
  funcao: string,
  chave: string,
  args: Record<string, unknown>
): Promise<ResultadoFerramenta> {
  try {
    const { data, error } = await admin.rpc(funcao, {
      ...args,
      p_quem: {
        empresa_id: identidade.empresaId,
        usuario_id: identidade.usuarioId,
        client_id: identidade.clientId,
        chave_requisicao: chave,
      },
      p_session_id: identidade.sessionId,
    });
    if (error || !data || typeof data.id !== "string") {
      return resultadoErro("Não foi possível preparar. Confira os dados e se o usuário pode fazer isso na Pilar.");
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
