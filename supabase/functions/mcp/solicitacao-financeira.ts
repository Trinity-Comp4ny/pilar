/**
 * Contrato de domínio para a primeira solicitação de escrita MCP (SPEC 151, fase 2).
 * Ainda não registrado no tools/list: depende do consentimento granular, persistência
 * e da revisão humana na Caixa de entrada. Não recebe dinheiro nem altera lançamentos.
 */
export type LancamentoProposto = {
  tipo: "receita" | "despesa";
  descricao: string;
  valor_centavos: number;
  data_vencimento: string;
  projeto_id?: string;
};

export type EntradaLancamento = LancamentoProposto & { chave_requisicao: string };
type ResultadoEntrada = { ok: true; dados: EntradaLancamento } | { ok: false; erro: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CAMPOS = new Set(["tipo", "descricao", "valor_centavos", "data_vencimento", "projeto_id", "chave_requisicao"]);

function dataValida(data: unknown): data is string {
  if (typeof data !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
  const instante = new Date(data + "T00:00:00.000Z");
  return Number.isFinite(instante.getTime()) && instante.toISOString().slice(0, 10) === data && data >= "2000-01-01" &&
    data <= "2100-12-31";
}

/** Validação de domínio sem conversão implícita, defaults financeiros ou campos extras. */
export function validarLancamentoProposto(entrada: unknown): ResultadoEntrada {
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) {
    return { ok: false, erro: "Informe os dados do lançamento." };
  }
  const dados = entrada as Record<string, unknown>;
  if (Object.keys(dados).some((key) => !CAMPOS.has(key))) {
    return { ok: false, erro: "Há campos não permitidos na solicitação." };
  }
  const { tipo, descricao, valor_centavos, data_vencimento, projeto_id, chave_requisicao } = dados;
  if (tipo !== "receita" && tipo !== "despesa") return { ok: false, erro: "Informe receita ou despesa." };
  if (typeof descricao !== "string" || !descricao.trim() || descricao.trim().length > 200) {
    return { ok: false, erro: "Informe uma descrição de até 200 caracteres." };
  }
  if (typeof valor_centavos !== "number" || !Number.isSafeInteger(valor_centavos) ||
    valor_centavos <= 0 || valor_centavos > 100_000_000_000) {
    return { ok: false, erro: "Informe um valor positivo em centavos, sem casas decimais." };
  }
  if (!dataValida(data_vencimento)) return { ok: false, erro: "Informe uma data de vencimento válida." };
  if (projeto_id !== undefined && (typeof projeto_id !== "string" || !UUID.test(projeto_id))) {
    return { ok: false, erro: "Projeto inválido." };
  }
  if (typeof chave_requisicao !== "string" || !UUID.test(chave_requisicao)) {
    return { ok: false, erro: "Informe uma chave UUID estável para a solicitação." };
  }
  return {
    ok: true,
    dados: {
      tipo,
      descricao: descricao.trim(),
      valor_centavos,
      data_vencimento,
      ...(typeof projeto_id === "string" ? { projeto_id: projeto_id.toLowerCase() } : {}),
      chave_requisicao: chave_requisicao.toLowerCase(),
    },
  };
}

export type ContextoSolicitacao = {
  empresaId: string;
  usuarioId: string;
  clientId: string;
  /** Derivados do token verificado, grant ativo e permissões efetivas no servidor. */
  grantAtivo: boolean;
  permitePrepararFinanceiro: boolean;
  podeEditarFinanceiro: boolean;
};

export type RascunhoFinanceiro = {
  empresa_id: string;
  created_by: string;
  agent_type: "mcp_lancamento_financeiro";
  status: "pending_review";
  entity_type: "receita" | "despesa";
  idempotency_key: string;
  input: { origem: "mcp"; client_id: string; fingerprint: string };
  result: LancamentoProposto;
};

type Dependencias = {
  /** Deve consultar o projeto com o cliente RLS do usuário e exigir empresa correspondente. */
  projetoVisivel: (projetoId: string, empresaId: string) => Promise<boolean>;
  /** Inserção atômica por empresa + chave; no conflito retorna o registro existente sem alterá-lo. */
  persistirOuEncontrar: (rascunho: RascunhoFinanceiro) => Promise<{ id: string; fingerprint: string; status: string }>;
};

async function sha256(texto: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Somente prepara um run pendente; o tipo novo não é aceito pelas RPCs antigas de criação.
 * Nenhum lançamento (receita/despesa) e nenhuma ação de pagamento podem ser feitos aqui.
 */
export async function prepararSolicitacaoFinanceira(
  contexto: ContextoSolicitacao,
  entrada: unknown,
  deps: Dependencias
): Promise<{ ok: true; id: string; status: string } | { ok: false; erro: string }> {
  if (!contexto.empresaId || !contexto.usuarioId || !contexto.clientId || !contexto.grantAtivo ||
    !contexto.permitePrepararFinanceiro || !contexto.podeEditarFinanceiro) {
    return { ok: false, erro: "Sem permissão para preparar lançamentos financeiros." };
  }
  const validacao = validarLancamentoProposto(entrada);
  if (!validacao.ok) return validacao;
  const { chave_requisicao, ...proposta } = validacao.dados;
  if (proposta.projeto_id && !await deps.projetoVisivel(proposta.projeto_id, contexto.empresaId)) {
    return { ok: false, erro: "Projeto não encontrado ou sem acesso." };
  }
  // Escopo do grant/usuário: um app não reaproveita uma solicitação de outro.
  const chave = "mcp-financeiro:" + await sha256(JSON.stringify([
    contexto.empresaId, contexto.usuarioId, contexto.clientId, chave_requisicao,
  ]));
  const fingerprint = await sha256(JSON.stringify(proposta));
  const registro = await deps.persistirOuEncontrar({
    empresa_id: contexto.empresaId,
    created_by: contexto.usuarioId,
    agent_type: "mcp_lancamento_financeiro",
    status: "pending_review",
    entity_type: proposta.tipo,
    idempotency_key: chave,
    input: { origem: "mcp", client_id: contexto.clientId, fingerprint },
    result: proposta,
  });
  if (registro.fingerprint !== fingerprint) {
    return { ok: false, erro: "A chave da solicitação já foi usada com dados diferentes." };
  }
  return { ok: true, id: registro.id, status: registro.status };
}
