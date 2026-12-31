import type { EnderecosMcp } from "./protocolo.ts";

/** Quem repassa pelo endereço próprio (infra/mcp-endereco) avisa por qual endereço veio. */
export const CABECALHO_ENDERECO = "x-pilar-mcp-endereco";

/**
 * Endereços anunciados ao cliente. Quem conectou pelo endereço próprio recebe o próprio; quem
 * conectou pelo endereço do projeto continua recebendo o do projeto, e não precisa reconectar.
 * O cabeçalho só escolhe entre os dois: valor diferente do configurado é ignorado.
 *
 * O emissor é SEMPRE o do projeto: o Supabase Auth não troca o emissor nem com domínio
 * customizado, e o cliente recusa a conexão se o anunciado não bater com ele.
 */
export function enderecosDaChamada(headers: Headers, supabaseUrl: string, publico?: string): EnderecosMcp {
  const base = supabaseUrl.replace(/\/$/, "");
  const proprio = publico?.replace(/\/$/, "");
  const veioPeloProprio = !!proprio && headers.get(CABECALHO_ENDERECO)?.replace(/\/$/, "") === proprio;
  return {
    recurso: veioPeloProprio ? proprio : `${base}/functions/v1/mcp`,
    servidorDeAutorizacao: `${base}/auth/v1`,
  };
}
