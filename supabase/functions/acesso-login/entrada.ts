export type TipoAcesso = "campo" | "portal";

export interface EntradaLogin {
  tipo: TipoAcesso;
  email: string;
  senha: string;
  token: string | null;
}

/** Valida o corpo do login. Devolve null se algo estiver fora do contrato. */
export function entradaLogin(corpo: unknown): EntradaLogin | null {
  if (!corpo || typeof corpo !== "object") return null;
  const c = corpo as Record<string, unknown>;
  if (c.tipo !== "campo" && c.tipo !== "portal") return null;
  if (typeof c.email !== "string" || typeof c.senha !== "string") return null;
  const email = c.email.trim();
  if (!email || email.length > 320 || !c.senha || c.senha.length > 512) return null;
  const token =
    typeof c.captcha_token === "string" && c.captcha_token.length > 0 && c.captcha_token.length <= 2048
      ? c.captcha_token
      : null;
  return { tipo: c.tipo, email, senha: c.senha, token };
}

/** Nome da RPC e dos parâmetros para cada tipo de acesso. */
export function chamadaRpc(e: EntradaLogin): { nome: string; args: Record<string, string> } {
  return { nome: e.tipo === "campo" ? "campo_login" : "portal_login", args: { p_email: e.email, p_senha: e.senha } };
}
