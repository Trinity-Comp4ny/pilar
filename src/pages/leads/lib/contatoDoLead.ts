import { onlyDigits } from "@/lib/maskUtils";

export interface LinksDeContato {
  ligar?: string;
  whatsapp?: string;
  email?: string;
}

/** Links para falar com o lead. WhatsApp só com celular: 11 dígitos, ou 13 já com o 55 do Brasil. */
export function linksDeContato(contato: string | null | undefined, email: string | null | undefined): LinksDeContato {
  // "(11) 3333-0000 / (11) 99999-0000": vale o primeiro número de cada tipo.
  const numeros = (contato ?? "")
    .split(/[/;,|]|\se\s/)
    .map(onlyDigits)
    .filter((n) => n.length >= 10 && n.length <= 13);
  const comPais = (n: string) => (n.length >= 12 ? n : `55${n}`);
  const celular = numeros.find((n) => /^55\d{2}9\d{8}$/.test(comPais(n)));
  const endereco = email?.trim();
  return {
    ligar: numeros[0] && `tel:+${comPais(numeros[0])}`,
    whatsapp: celular && `https://wa.me/${comPais(celular)}`,
    email: endereco ? `mailto:${endereco}` : undefined,
  };
}
