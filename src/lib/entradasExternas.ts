const HOSTS_EXTERNOS = {
  production: {
    campo: "campo.pilarsoft.com.br",
    portal: "portal.pilarsoft.com.br",
  },
  staging: {
    campo: "staging.campo.pilarsoft.com.br",
    portal: "staging.portal.pilarsoft.com.br",
  },
} as const;

type EntradaExterna = "campo" | "portal";
type Ambiente = keyof typeof HOSTS_EXTERNOS;

export function entradaExternaPorHost(host: string): EntradaExterna | null {
  if (host === HOSTS_EXTERNOS.production.campo || host === HOSTS_EXTERNOS.staging.campo) return "campo";
  if (host === HOSTS_EXTERNOS.production.portal || host === HOSTS_EXTERNOS.staging.portal) return "portal";
  return null;
}

export function ambienteDaEntradaExterna(host: string): Ambiente | null {
  const entrada = entradaExternaPorHost(host);
  if (!entrada) return null;
  return HOSTS_EXTERNOS.production[entrada] === host ? "production" : "staging";
}

const CAMINHO_LOGIN: Record<EntradaExterna, string> = { campo: "/campo/login", portal: "/cliente/login" };

/**
 * Endereço do login do Campo ou do portal a partir do host atual: nos domínios da Pilar vai para
 * o subdomínio do mesmo ambiente; fora deles (local, preview) fica no próprio app.
 */
export function urlDoLoginExterno(entrada: EntradaExterna, hostAtual: string): string {
  const caminho = CAMINHO_LOGIN[entrada];
  if (!hostAtual.endsWith(".pilarsoft.com.br")) return caminho;
  const ambiente: Ambiente = hostAtual.startsWith("staging.") ? "staging" : "production";
  return `https://${HOSTS_EXTERNOS[ambiente][entrada]}${caminho}`;
}
