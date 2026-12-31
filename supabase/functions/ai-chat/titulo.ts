/** Cabe numa linha do histórico. */
const MAXIMO = 48;

const ABERTURA =
  /^(oi|ol[áa]|bom dia|boa tarde|boa noite|por favor|por gentileza|preciso que voc[êe]|eu quero|quero|gostaria de|voc[êe] pode|pode|me (diga|mostre|fala|fale))(?=[\s,!.:]|$)[\s,!.:]*/i;

/** Nome da conversa a partir do primeiro pedido, sem saudação e cortado em palavra inteira. */
export function tituloDaConversa(mensagem: string): string {
  const linha = mensagem.replace(/\s+/g, " ").trim();
  let texto = linha;
  for (let anterior = ""; anterior !== texto;) {
    anterior = texto;
    texto = texto.replace(ABERTURA, "");
  }
  // Só saudação: fica como a pessoa escreveu.
  texto = (texto || linha).replace(/[\s.,;:!?]+$/, "");
  if (texto.length > MAXIMO) {
    const corte = texto.slice(0, MAXIMO + 1).lastIndexOf(" ");
    texto = `${texto.slice(0, corte > 20 ? corte : MAXIMO).replace(/[\s.,;:!?]+$/, "")}…`;
  }
  return texto.charAt(0).toUpperCase() + texto.slice(1) || "Nova conversa";
}
