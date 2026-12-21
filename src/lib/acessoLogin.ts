import { supabase } from "@/integrations/supabase/client";
import { env } from "@/lib/env";

export type TipoAcesso = "campo" | "portal";

/** Captcha só é exigido quando há site key configurada (mesmo critério do cadastro). */
export const captchaAcessoRequerido = Boolean(env.VITE_TURNSTILE_SITE_KEY);

export interface RespostaAcesso {
  /** Retorno bruto da RPC (campo_login ou portal_login). */
  data: unknown;
  /** Estourou o limite de tentativas. */
  limite: boolean;
  /** O Turnstile não passou (ou faltou o token). */
  captcha: boolean;
}

/**
 * Login de Campo e Portal pela edge function `acesso-login`, que confere o Turnstile
 * e repassa o IP real às RPCs. Erro de rede propaga como exceção, como no rpc direto.
 */
export async function loginAcesso(
  tipo: TipoAcesso,
  email: string,
  senha: string,
  captchaToken: string | null
): Promise<RespostaAcesso> {
  const { data, error } = await supabase.functions.invoke("acesso-login", {
    body: { tipo, email, senha, captcha_token: captchaToken },
  });
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    if (status === 429) return { data: null, limite: true, captcha: false };
    if (status === 403) return { data: null, limite: false, captcha: true };
    throw error;
  }
  return { data: (data as { data?: unknown } | null)?.data ?? null, limite: false, captcha: false };
}
