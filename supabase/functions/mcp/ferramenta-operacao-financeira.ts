// Baixas e cadastros que mexem em dinheiro: o app prepara, a pessoa aprova na Pilar.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "../_shared/schemas.ts";
import { type DescricaoFerramenta, resultadoErro, resultadoOk, type ResultadoFerramenta } from "./protocolo.ts";

const ANOTACOES = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const NADA_MUDOU = "Nada muda até a pessoa aprovar em Pendências, na Pilar. Não há confirmação pela conversa.";
const texto = { type: "string", maxLength: 300 };
const numero = { type: "number", minimum: 0 };
const data = { type: "string", format: "date" };
const uuid = { type: "string", format: "uuid" };

export const FERRAMENTA_BAIXA: DescricaoFerramenta = {
  name: "preparar_baixa",
  title: "Preparar baixa ou pagamento",
  description: `Prepara marcar uma receita como recebida, uma despesa como paga, quitar parcelas antecipado ou pagar a fatura de um cartão. Informe busca (parte da descrição, ou do nome do cartão) ou o id devolvido numa busca anterior. Se mais de um registro servir, a ferramenta devolve as opções: mostre e pergunte, não escolha. Pagar fatura exige o nome da conta. ${NADA_MUDOU}`,
  inputSchema: {
    type: "object",
    properties: {
      operacao: { type: "string", enum: ["marcar_recebido", "marcar_pago", "quitar_parcela", "pagar_fatura"] },
      busca: texto,
      id: uuid,
      data,
      quantidade: { type: "integer", minimum: 1, maximum: 999 },
      conta: texto,
      chave_requisicao: uuid,
    },
    required: ["operacao", "chave_requisicao"],
    additionalProperties: false,
  },
  annotations: ANOTACOES,
};

export const FERRAMENTA_CADASTRO_FINANCEIRO: DescricaoFerramenta = {
  name: "preparar_cadastro_financeiro",
  title: "Preparar conta, cartão, marco ou aditivo",
  description: `Prepara uma conta bancária (nome, banco), um cartão (nome), um marco de faturamento (projeto_id, nome, valor) ou um aditivo em rascunho (projeto_id, descricao, itens). Valores em reais, só os que o usuário informou. ${NADA_MUDOU}`,
  inputSchema: {
    type: "object",
    properties: {
      tipo: { type: "string", enum: ["conta", "cartao", "marco", "aditivo"] },
      nome: texto,
      banco: texto,
      saldo_inicial: numero,
      chave_pix: texto,
      tipo_chave_pix: texto,
      limite: numero,
      dia_fechamento: { type: "integer", minimum: 1, maximum: 31 },
      dia_vencimento: { type: "integer", minimum: 1, maximum: 31 },
      bandeira: { type: "string", enum: ["credito", "debito"] },
      conta: texto,
      projeto_id: uuid,
      valor: numero,
      disciplina: texto,
      percentual: numero,
      data_prevista: data,
      descricao: texto,
      justificativa: texto,
      itens: {
        type: "array",
        maxItems: 30,
        items: {
          type: "object",
          properties: { descricao: texto, disciplina: texto, horas: numero, custo: numero },
          required: ["descricao"],
          additionalProperties: false,
        },
      },
      chave_requisicao: uuid,
    },
    required: ["tipo", "chave_requisicao"],
    additionalProperties: false,
  },
  annotations: ANOTACOES,
};

export const FERRAMENTA_FOLHA: DescricaoFerramenta = {
  name: "preparar_folha",
  title: "Preparar fechamento da folha",
  description: `Prepara fechar a folha de um mês. Nenhum salário é enviado ao app: os valores são calculados e aparecem só na Pilar, na aprovação. ${NADA_MUDOU}`,
  inputSchema: {
    type: "object",
    properties: {
      mes: { type: "integer", minimum: 1, maximum: 12 },
      ano: { type: "integer", minimum: 2000, maximum: 2100 },
      chave_requisicao: uuid,
    },
    required: ["mes", "ano", "chave_requisicao"],
    additionalProperties: false,
  },
  annotations: ANOTACOES,
};

const t = z.string().trim().min(1).max(300);
const n = z.number().nonnegative().max(1_000_000_000);
const d = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const dia = z.number().int().min(1).max(31);
const id = z.string().uuid();

const baixa = z
  .object({
    operacao: z.enum(["marcar_recebido", "marcar_pago", "quitar_parcela", "pagar_fatura"]),
    busca: t.optional(),
    id: id.optional(),
    data: d.optional(),
    quantidade: z.number().int().min(1).max(999).optional(),
    conta: t.optional(),
    chave_requisicao: id,
  })
  .strict();

const cadastro = z.discriminatedUnion("tipo", [
  z
    .object({
      tipo: z.literal("conta"),
      chave_requisicao: id,
      nome: t,
      banco: t,
      saldo_inicial: n.optional(),
      chave_pix: t.optional(),
      tipo_chave_pix: t.optional(),
    })
    .strict(),
  z
    .object({
      tipo: z.literal("cartao"),
      chave_requisicao: id,
      nome: t,
      limite: n.optional(),
      dia_fechamento: dia.optional(),
      dia_vencimento: dia.optional(),
      bandeira: z.enum(["credito", "debito"]).optional(),
      conta: t.optional(),
    })
    .strict(),
  z
    .object({
      tipo: z.literal("marco"),
      chave_requisicao: id,
      projeto_id: id,
      nome: t,
      valor: n.positive(),
      disciplina: t.optional(),
      percentual: n.max(100).optional(),
      data_prevista: d.optional(),
    })
    .strict(),
  z
    .object({
      tipo: z.literal("aditivo"),
      chave_requisicao: id,
      projeto_id: id,
      descricao: t,
      justificativa: t.optional(),
      itens: z
        .array(z.object({ descricao: t, disciplina: t.optional(), horas: n.optional(), custo: n.optional() }).strict())
        .max(30)
        .optional(),
    })
    .strict(),
]);

const folha = z
  .object({ mes: z.number().int().min(1).max(12), ano: z.number().int().min(2000).max(2100), chave_requisicao: id })
  .strict();

type Identidade = { empresaId: string; usuarioId: string; clientId: string | null; sessionId: string | null };
type Opcao = { id: string; nome: string; valor?: number; vencimento?: string };
type Linha = Record<string, unknown>;

const MAX_OPCOES = 10;
const trecho = (s: string) => `%${s.replace(/[\\%_]/g, "\\$&")}%`;

/** Só o que ainda está em aberto, do escritório da pessoa. */
async function emAberto(
  admin: SupabaseClient,
  empresaId: string,
  operacao: z.infer<typeof baixa>["operacao"],
  filtro: { id?: string; busca?: string }
): Promise<Opcao[]> {
  const tabela = {
    marcar_recebido: "receitas",
    marcar_pago: "despesas",
    quitar_parcela: "grupos_parcela",
    pagar_fatura: "faturas",
  }[operacao];
  const colunas = {
    receitas: "id, descricao, valor, data_vencimento",
    despesas: "id, descricao, valor, data_vencimento",
    grupos_parcela: "id, descricao",
    faturas: "id, mes_referencia, ano_referencia, valor_total, data_vencimento, cartoes!inner(nome)",
  }[tabela]!;
  let q = admin.from(tabela).select(colunas).eq("empresa_id", empresaId).is("deleted_at", null);
  if (operacao === "marcar_recebido" || operacao === "marcar_pago") q = q.in("status", ["Pendente", "Atrasado"]);
  if (operacao === "marcar_pago") q = q.not("is_fatura_payment", "is", true);
  if (operacao === "pagar_fatura") q = q.neq("status", "Paga");
  if (filtro.id) q = q.eq("id", filtro.id);
  else if (filtro.busca) {
    q = q.ilike(operacao === "pagar_fatura" ? "cartoes.nome" : "descricao", trecho(filtro.busca));
  }
  const { data: linhas, error } = await q.order("id").limit(MAX_OPCOES + 1);
  if (error) throw error;
  return ((linhas ?? []) as unknown as Linha[]).map((l) => ({
    id: String(l.id),
    nome:
      operacao === "pagar_fatura"
        ? `${(l.cartoes as { nome?: string } | null)?.nome ?? "Cartão"} ${l.mes_referencia}/${l.ano_referencia}`
        : String(l.descricao ?? "Parcelamento"),
    ...(l.valor != null || l.valor_total != null ? { valor: Number(l.valor ?? l.valor_total) } : {}),
    ...(l.data_vencimento ? { vencimento: String(l.data_vencimento) } : {}),
  }));
}

/** Uma conta pelo nome; se não der para saber qual, devolve os nomes. */
async function contaPorNome(admin: SupabaseClient, empresaId: string, nome?: string) {
  const { data: contas, error } = await admin
    .from("contas")
    .select("id, nome")
    .eq("empresa_id", empresaId)
    .is("deleted_at", null)
    .order("nome");
  if (error) throw error;
  const todas = (contas ?? []) as { id: string; nome: string }[];
  const alvo = nome?.toLocaleLowerCase("pt-BR");
  const exatas = todas.filter((c) => c.nome.toLocaleLowerCase("pt-BR") === alvo);
  const parecidas = alvo ? todas.filter((c) => c.nome.toLocaleLowerCase("pt-BR").includes(alvo)) : [];
  const achadas = exatas.length ? exatas : parecidas;
  return achadas.length === 1
    ? { id: achadas[0].id }
    : { id: null, erro: `Informe qual conta: ${todas.map((c) => c.nome).join(", ") || "nenhuma cadastrada"}.` };
}

export async function executarOperacaoFinanceira(
  admin: SupabaseClient,
  identidade: Identidade,
  nome: string,
  argumentos: unknown
): Promise<ResultadoFerramenta> {
  if (!identidade.sessionId || !identidade.clientId) return resultadoErro("Sem autorização. Nada mudou.");
  try {
    let operacao: string;
    let dados: Linha;
    let chave: string;
    if (nome === FERRAMENTA_BAIXA.name) {
      const e = baixa.safeParse(argumentos);
      if (!e.success || (!e.data.id && !e.data.busca)) {
        return resultadoErro("Informe operacao, busca ou id, e chave_requisicao, sem campos extras.");
      }
      const opcoes = await emAberto(admin, identidade.empresaId, e.data.operacao, e.data);
      if (opcoes.length !== 1) {
        return resultadoOk({
          preparado: false,
          mensagem: opcoes.length
            ? "Mais de um registro serve. Pergunte qual e chame de novo com o id."
            : "Nenhum registro em aberto com essa busca. Nada mudou.",
          opcoes: opcoes.slice(0, MAX_OPCOES),
        });
      }
      let contaId: string | null = null;
      if (e.data.operacao === "pagar_fatura") {
        const conta = await contaPorNome(admin, identidade.empresaId, e.data.conta);
        if (!conta.id) return resultadoErro(conta.erro!);
        contaId = conta.id;
      }
      operacao = e.data.operacao;
      chave = e.data.chave_requisicao;
      dados = {
        id: opcoes[0].id,
        ...(e.data.data ? { data: e.data.data } : {}),
        ...(e.data.quantidade && operacao === "quitar_parcela" ? { quantidade: e.data.quantidade } : {}),
        ...(contaId ? { conta_id: contaId } : {}),
      };
    } else if (nome === FERRAMENTA_FOLHA.name) {
      const e = folha.safeParse(argumentos);
      if (!e.success) return resultadoErro("Informe mes, ano e chave_requisicao, sem campos extras.");
      operacao = "fechar_folha";
      chave = e.data.chave_requisicao;
      dados = { mes: e.data.mes, ano: e.data.ano };
    } else {
      const e = cadastro.safeParse(argumentos);
      if (!e.success) return resultadoErro("Dados inválidos. Confira os campos obrigatórios do tipo, sem extras.");
      const { tipo, chave_requisicao, ...campos } = e.data;
      operacao = `criar_${tipo}`;
      chave = chave_requisicao;
      dados = campos;
      if (e.data.tipo === "cartao") {
        const { conta, bandeira, ...resto } = campos as Linha;
        dados = { ...resto, ...(bandeira ? { tipo: bandeira } : {}) };
        if (conta) {
          const achada = await contaPorNome(admin, identidade.empresaId, String(conta));
          if (!achada.id) return resultadoErro(achada.erro!);
          dados.conta_pagamento_id = achada.id;
        }
      }
    }
    const { data: pedido, error } = await admin.rpc("mcp_operacao_preparar_financeiro", {
      p_operacao: operacao,
      p_dados: dados,
      p_quem: {
        empresa_id: identidade.empresaId,
        usuario_id: identidade.usuarioId,
        client_id: identidade.clientId,
        chave_requisicao: chave,
      },
      p_session_id: identidade.sessionId,
    });
    if (error || !pedido || typeof pedido.id !== "string") {
      return resultadoErro(
        "Não foi possível preparar. Confira o registro, se ainda está em aberto e se o usuário pode fazer isso na Pilar."
      );
    }
    return resultadoOk({
      solicitacao_id: pedido.id,
      status: pedido.status,
      mudanca: pedido.mudanca,
      mensagem: pedido.status === "pending_review" ? NADA_MUDOU : "Este pedido já foi decidido.",
    });
  } catch {
    return resultadoErro("Não foi possível concluir. Tente novamente.");
  }
}
