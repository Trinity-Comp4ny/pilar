type EntradaExterna = "campo" | "portal";

const CONFIG_POR_ENTRADA = {
  campo: "CAMPO_ORIGIN",
  portal: "PORTAL_ORIGIN",
} as const;

/** O destino vem da configuração do ambiente, nunca da origem do solicitante. */
export function origemDaEntradaExterna(
  entrada: EntradaExterna,
  env: (key: string) => string | undefined = (key) => Deno.env.get(key),
): string {
  const origem = env(CONFIG_POR_ENTRADA[entrada])?.trim().replace(/\/+$/, "");
  const permitidas = env("ALLOWED_ORIGINS")?.split(",").map((item) => item.trim().replace(/\/+$/, ""));
  if (origem && permitidas?.includes(origem)) {
    try {
      const url = new URL(origem);
      if (url.protocol === "https:" && url.origin === origem) return origem;
    } catch {
      // Configuração inválida: mantém o endereço anterior.
    }
  }
  return (env("APP_URL")?.trim() || "https://app.pilarsoft.com.br").replace(/\/+$/, "");
}
