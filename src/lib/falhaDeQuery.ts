import { avisarAssinaturaSuspensa, ehErroDeAssinaturaSuspensa } from "@/lib/assinaturaSuspensa";
import { monitoring } from "@/lib/monitoring";
import { getRawErrorMessage } from "@/lib/safeError";
import { jaReportadoPelaRede } from "@/lib/supabaseFetch";

/**
 * Falha do react-query que a camada de rede (supabaseFetch) ainda não reportou: sem duplicar, e
 * com fingerprint por origem para não virar tudo uma issue só, "Erro inesperado".
 */
export function reportarFalha(origem: "query" | "mutation", err: unknown, extra: Record<string, unknown>, chave = "") {
  if (jaReportadoPelaRede(err)) return;
  // Supabase retorna PostgrestError (objeto plano, não instanceof Error);
  // sem isso o Sentry recebia "[object Object]" e perdia a causa real.
  const raw = getRawErrorMessage(err) || "Erro inesperado";
  monitoring.captureException(
    err instanceof Error ? err : new Error(raw),
    { source: `react-query.${origem}`, ...extra },
    { fingerprint: ["react-query", origem, chave, raw] }
  );
}

/** O que toda ação que falhou precisa, mesmo quando a tela dá o próprio aviso. */
export function registrarFalhaDeAcao(erro: unknown, variables: unknown) {
  if (ehErroDeAssinaturaSuspensa(erro)) avisarAssinaturaSuspensa();
  reportarFalha("mutation", erro, { variables });
}
