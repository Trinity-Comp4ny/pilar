/**
 * Fronteira MCP da solicitação financeira. Ainda não importada pelo transporte:
 * a ativação depende da UI de consentimento/revisão e da homologação autenticada.
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "../_shared/schemas.ts";
import { type DescricaoFerramenta, resultadoErro, resultadoOk, type ResultadoFerramenta } from "./protocolo.ts";
import { prepararSolicitacaoFinanceira } from "./solicitacao-financeira.ts";
import { dependenciasFinanceiras } from "./solicitacao-financeira-db.ts";

export const FERRAMENTA_FINANCEIRA: DescricaoFerramenta = {
  name: "preparar_lancamento_financeiro",
  title: "Preparar lançamento financeiro para revisão",
  description: "Prepara uma solicitação de receita ou despesa pendente para revisão humana na Pilar. Não registra o lançamento, não paga e não dá baixa. Use uma chave UUID estável para repetir a mesma solicitação, sem trocar os dados.",
  inputSchema: {
    type: "object",
    properties: {
      tipo: { type: "string", enum: ["receita", "despesa"] },
      descricao: { type: "string", minLength: 1, maxLength: 200 },
      valor_centavos: { type: "integer", minimum: 1, maximum: 100_000_000_000 },
      data_vencimento: { type: "string", format: "date" },
      projeto_id: { type: "string", format: "uuid" },
      chave_requisicao: { type: "string", format: "uuid" },
    },
    required: ["tipo", "descricao", "valor_centavos", "data_vencimento", "chave_requisicao"],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};

const entradaFinanceira = z.object({
  tipo: z.enum(["receita", "despesa"]),
  descricao: z.string().trim().min(1).max(200),
  valor_centavos: z.number().int().min(1).max(100_000_000_000),
  data_vencimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  projeto_id: z.string().uuid().optional(),
  chave_requisicao: z.string().uuid(),
}).strict();

/** Identidade já verificada por getUser; nunca recebida dos argumentos MCP. */
type Identidade = { empresaId: string; usuarioId: string; clientId: string | null; sessionId: string | null };

/** Não confiar em cache, JWT antigo ou no resultado de tools/list. */
export async function permissaoFinanceiraAtiva(db: SupabaseClient, clientId: string | null): Promise<boolean> {
  if (!clientId || !z.string().uuid().safeParse(clientId).success) return false;
  try {
    const { data, error } = await db.rpc("mcp_financeiro_permissao", { p_client_id: clientId }, { get: true });
    return !error && data === true;
  } catch {
    return false;
  }
}

export async function executarPreparacaoFinanceira(
  comoUsuario: SupabaseClient,
  admin: SupabaseClient,
  identidade: Identidade,
  argumentos: unknown
): Promise<ResultadoFerramenta> {
  if (!identidade.sessionId || !z.string().uuid().safeParse(identidade.sessionId).success || !identidade.clientId || !await permissaoFinanceiraAtiva(comoUsuario, identidade.clientId)) {
    return resultadoErro("Sem autorização para preparar lançamentos. Revise as permissões na Pilar.");
  }
  const dados = entradaFinanceira.safeParse(argumentos);
  if (!dados.success) return resultadoErro("Dados inválidos. Informe tipo, descrição, valor em centavos, vencimento e chave UUID; sem campos extras.");
  try {
    // A RPC verifica sessão, consentimento, tenant, opt-in, sigilo financeiro
    // e assinatura. A persistência revalida e bloqueia o grant atomicamente.
    const r = await prepararSolicitacaoFinanceira(
      { ...identidade, clientId: identidade.clientId, grantAtivo: true, permitePrepararFinanceiro: true, podeEditarFinanceiro: true },
      dados.data,
      dependenciasFinanceiras(comoUsuario, admin, identidade.sessionId)
    );
    return r.ok
      ? resultadoOk({ solicitacao_id: r.id, status: r.status, mensagem: "Solicitação preparada. Revise o pedido na Pilar; nenhum pagamento ou baixa foi realizado." })
      : resultadoErro(r.erro);
  } catch {
    return resultadoErro("Não foi possível preparar a solicitação. Tente novamente em instantes.");
  }
}
