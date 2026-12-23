const KNOWN_USER_ERRORS: Record<string, string> = {
  // Chaves específicas vêm antes das genéricas: o loop devolve o primeiro match
  // e "duplicate key value" abaixo casaria com o código de projeto também.
  // capacidade:* (SPEC 098): quem usa useMutation cai aqui via o onError global
  // do queryClient (App.tsx) MESMO já tratando o erro localmente pra abrir o
  // desbloqueio (ver src/lib/capacidade.ts) — os dois toasts/diálogos coexistem,
  // então a mensagem aqui precisa fazer sentido sozinha, não repetir o diálogo.
  empresa_assinatura_suspensa:
    "A assinatura da sua empresa está suspensa. Regularize o pagamento para voltar a editar.",
  empresa_em_leitura: "Sua empresa está em modo somente leitura. Assine para voltar a editar.",
  "capacidade:projetos": "Limite de projetos ativos atingido.",
  "capacidade:obras": "Limite de obras ativas atingido.",
  "capacidade:leads": "Limite de leads ativos atingido.",
  projetos_unique_empresa_codigo: "Já existe um projeto com esse código.",
  "valor de contrato": "Só quem tem acesso ao Financeiro pode informar valor de contrato ou margem.",
  "duplicate key value": "Já existe um registro com esses dados.",
  "violates foreign key": "Este registro está vinculado a outros dados e não pode ser alterado.",
  "violates not-null": "Preencha todos os campos obrigatórios.",
  "violates check constraint": "Os dados informados são inválidos.",
  "row-level security": "Você não tem permissão para realizar esta ação.",
  "permission denied": "Você não tem permissão para realizar esta ação.",
  "JWT expired": "Sua sessão expirou. Faça login novamente.",
  "Invalid login credentials": "Credenciais inválidas.",
  "Lead não encontrado": "Lead não encontrado.",
  "Lead já foi convertido": "Este lead já foi convertido em cliente.",
  "checklist da disciplina": "O checklist da disciplina ainda tem itens em aberto.",
  "não tem responsável com acesso": "A disciplina não tem responsável com acesso à Pilar.",
  "não corresponde mais ao extrato":
    "Um dos lançamentos mudou enquanto você conferia. Nada foi gravado: confira a lista e tente de novo.",
  "já foi resolvida": "Uma das movimentações já foi resolvida. Nada foi gravado: confira a lista e tente de novo.",
  "taxa do cartão acompanha": "A taxa do cartão acompanha a venda. Para mudar ou excluir, altere a receita.",
  "Usuário não associado": "Usuário não está associado a uma empresa.",
};

/**
 * Extrai a mensagem crua de um erro desconhecido, incluindo PostgrestError
 * (objeto plano com `.message`, não é `instanceof Error`). Uso: telemetria
 * (Sentry precisa da mensagem real, não da sanitizada por getSafeErrorMessage).
 */
export function getRawErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (typeof error === "object" && error !== null && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return "";
}

/**
 * Mensagem de um RAISE EXCEPTION das nossas RPCs (código P0001): é texto escrito
 * para o usuário. Qualquer outro erro passa pela versão sanitizada.
 */
export function getRpcErrorMessage(error: unknown, fallback: string): string {
  const code = (error as { code?: unknown } | null)?.code;
  return code === "P0001" ? getRawErrorMessage(error) : getSafeErrorMessage(error, fallback);
}

/**
 * Converts an unknown error into a user-safe message.
 * Prevents leaking internal database schema, table names, or constraint details.
 *
 * Handles: Error instances, plain strings, and PostgrestError objects
 * (which are plain objects with a `message` property, not Error instances).
 */
export function getSafeErrorMessage(error: unknown, fallback = "Ocorreu um erro. Tente novamente."): string {
  const raw = getRawErrorMessage(error);

  for (const [pattern, userMessage] of Object.entries(KNOWN_USER_ERRORS)) {
    if (raw.toLowerCase().includes(pattern.toLowerCase())) {
      return userMessage;
    }
  }

  return fallback;
}
