// SPEC 151: write beta somente em staging, desligada por padrão.
const PROJETO_STAGING = "https://rizaklgstyfrwgmdsldf.supabase.co";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function escritaFinanceiraStaging(url: string, flag: string | undefined): boolean {
  return flag === "true" && url.replace(/\/$/, "") === PROJETO_STAGING;
}

export function sessaoExternaVerificada(clientId: string | null, sessionId: unknown): string | null {
  return clientId && UUID.test(clientId) && typeof sessionId === "string" && UUID.test(sessionId) ? sessionId : null;
}
