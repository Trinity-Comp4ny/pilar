// Contatos públicos oficiais da Pilar, não contatos de escritórios (tenants).
export const CONTATOS_PILAR = {
  suporte: "suporte@pilarsoft.com.br",
  /** Remetente padrão do e-mail transacional; `RESEND_FROM` no servidor pode sobrepor. */
  remetente: "no-reply@pilarsoft.com.br",
  whatsapp: "+55 14 99878-1100",
} as const;

const WA = `https://wa.me/${CONTATOS_PILAR.whatsapp.replace(/\D/g, "")}`;

export const whatsappDoChamado = (protocolo: string) =>
  `${WA}?text=${encodeURIComponent(`Olá! Quero falar sobre o chamado ${protocolo}.`)}`;

export const WHATSAPP_SUPORTE_PILAR = `${WA}?text=Ol%C3%A1!%20Preciso%20de%20suporte%20t%C3%A9cnico%20na%20Pilar.`;
