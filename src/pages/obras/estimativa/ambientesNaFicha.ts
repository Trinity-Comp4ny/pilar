import type { AmbienteConferido } from "@/lib/ambientesDoCliente";
import type { Ficha } from "@/schemas/estimativaObra";

type Contagem = Partial<Pick<Ficha, "quartos" | "suites" | "banheiros" | "lavabo" | "piscina" | "gourmet">>;

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/**
 * Conta o programa da obra pelos nomes dos ambientes conferidos (SPEC 210, fase 3). O começo do nome decide:
 * "Banho suíte" é banheiro, "Closet suíte" não é suíte. O que não aparece no projeto fica como estava na ficha.
 */
export function contarAmbientes(ambientes: AmbienteConferido[]): Contagem {
  const lista = ambientes.map((a) => ({ nome: semAcento(a.nome), area: a.area }));
  const contar = (r: RegExp) => lista.filter((a) => r.test(a.nome)).length;
  const suites = contar(/^(suite|(quarto|dormitorio|dorm)\b.*\bsuite)/);
  // Na ficha, toda suíte também é um quarto.
  const quartos =
    suites + lista.filter((a) => /^(quarto|dormitorio|dorm\b)/.test(a.nome) && !/\bsuite/.test(a.nome)).length;
  const banheiros = contar(/^(banh(o|eiro)|bwc|wc|w\.c|sanitario|instalacao sanitaria)/);
  const lavabo = contar(/^lavabo/);
  const piscina = lista.filter((a) => /^piscina/.test(a.nome)).reduce((t, a) => t + a.area, 0);
  return {
    ...(quartos > 0 && { quartos, suites }),
    ...(banheiros > 0 && { banheiros }),
    ...(lavabo > 0 && { lavabo }),
    ...(piscina > 0 && { piscina }),
    ...(contar(/gourmet|churrasqueira/) > 0 && { gourmet: true }),
  };
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** O que a leitura preencheu, para a pessoa conferir. Nulo quando nada foi reconhecido. */
export function textoDaContagem(c: Contagem): string | null {
  const partes = [
    c.quartos ? plural(c.quartos, "quarto", "quartos") : null,
    c.suites ? plural(c.suites, "suíte", "suítes") : null,
    c.banheiros ? plural(c.banheiros, "banheiro", "banheiros") : null,
    c.lavabo ? plural(c.lavabo, "lavabo", "lavabos") : null,
    c.piscina ? "piscina" : null,
    c.gourmet ? "área gourmet" : null,
  ].filter(Boolean);
  return partes.length ? partes.join(", ") : null;
}
