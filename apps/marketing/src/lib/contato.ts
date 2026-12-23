// Canais comerciais. A demonstração e a conversa sobre implantação são
// opcionais: a contratação direta continua disponível nos cartões dos planos.

/** Página do site com a agenda embutida. Todo botão de demonstração leva para cá. */
export const DEMO_PATH = "/demonstracao";

/**
 * Página de reserva da demonstração no Calendly, para quem prefere abrir fora do site.
 * O "30min" é só o endereço do evento: a reunião dura 1 hora. Mudar o endereço no
 * Calendly quebra a agenda do site até esta linha mudar junto.
 */
export const DEMO_URL = "https://calendly.com/matheus-rezende-bezcompany/30min";

/**
 * A mesma agenda no formato embutido. O Calendly avisa a página por postMessage
 * quando a reserva é concluída (ver Demonstracao.tsx); a CSP do site (vercel.json
 * e firebase.marketing.json) libera `frame-src https://calendly.com` só por causa dele.
 */
export const DEMO_EMBED_URL = `${DEMO_URL}?embed_domain=pilarsoft.com.br&embed_type=Inline&hide_gdpr_banner=1&locale=pt-BR`;

export const WHATSAPP_COMERCIAL_URL = "https://wa.me/5514998781100";

/** Conversa já aberta com a saudação, para o visitante só apertar enviar. */
export function linkWhatsapp(): string {
  return `${WHATSAPP_COMERCIAL_URL}?text=${encodeURIComponent("Olá! Gostaria de conhecer a Pilar.")}`;
}

/**
 * Perfis oficiais da Pilar. Os mesmos endereços entram no `sameAs` do JSON-LD
 * (apps/marketing/index.html): é por eles que o Google liga o site aos perfis.
 */
export const REDES_SOCIAIS = [
  { nome: "Instagram", rotulo: "Pilar no Instagram (@pilarsoft.app)", url: "https://www.instagram.com/pilarsoft.app/" },
  { nome: "LinkedIn", rotulo: "Pilar no LinkedIn", url: "https://www.linkedin.com/company/pilarsoft/" },
] as const;
