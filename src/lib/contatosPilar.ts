// Contatos públicos oficiais da Pilar, não contatos de escritórios (tenants).
export const CONTATOS_PILAR = {
  whatsapp: "+55 (14) 99878-1100",
  whatsappDigits: "5514998781100",
  suporte: "suporte@pilarsoft.com.br",
  contato: "contato@pilarsoft.com.br",
  financeiro: "financeiro@pilarsoft.com.br",
  privacidade: "privacidade@pilarsoft.com.br",
  seguranca: "seguranca@pilarsoft.com.br",
} as const;

export const WHATSAPP_SUPORTE_PILAR = `https://wa.me/${CONTATOS_PILAR.whatsappDigits}?text=${encodeURIComponent("Olá! Preciso de suporte técnico na Pilar.")}`;
