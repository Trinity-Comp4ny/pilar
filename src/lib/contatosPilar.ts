// Contatos públicos oficiais da Pilar, não contatos de escritórios (tenants).
export const CONTATOS_PILAR = {
  suporte: "suporte@pilarsoft.com.br",
} as const;

export const whatsappDoChamado = (protocolo: string) =>
  `https://wa.me/5514998781100?text=${encodeURIComponent(`Olá! Quero falar sobre o chamado ${protocolo}.`)}`;

export const WHATSAPP_SUPORTE_PILAR =
  "https://wa.me/5514998781100?text=Ol%C3%A1!%20Preciso%20de%20suporte%20t%C3%A9cnico%20na%20Pilar.";
