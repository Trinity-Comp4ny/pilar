import { z } from "../_shared/schemas.ts";
import { espacos, trechoLiteral } from "../_shared/trecho.ts";

export const MAX_BRIEFING = 12000;

export const EntradaSchema = z.object({
  briefing: z.string().trim().min(20).max(MAX_BRIEFING),
  fluxo_id: z.string().uuid().nullish(),
});

/** O que o modelo devolve. Sem campo de preço nem de prazo: não há onde ele escrever um. */
export const SaidaSchema = z.object({
  local: z.string().max(300).nullish().catch(null),
  area_m2: z.number().positive().max(9_999_999).nullish().catch(null),
  itens: z
    .array(
      z.object({
        nome: z.string().min(1).max(120),
        entregaveis: z.array(z.string().max(200)).max(20).nullish().catch(null),
        trecho: z.string().max(1000).default(""),
      })
    )
    .max(30)
    .default([]),
  perguntas: z.array(z.string().min(1).max(300)).max(10).default([]),
});
export type Saida = z.infer<typeof SaidaSchema>;

export interface Rascunho {
  local: string | null;
  area_m2: number | null;
  itens: { nome: string; entregaveis: string[]; trecho: string }[];
  perguntas: string[];
}

export const chave = (t: string) =>
  espacos(t)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

/** A área só vale se o número está escrito no briefing (1.250,5 ou 1250.5). */
function areaNoTexto(area: number | null | undefined, texto: string): number | null {
  if (!area) return null;
  const numeros = texto.match(/\d+(?:[.,]\d+)*/g) ?? [];
  const lidos = numeros.map((n) =>
    Number(/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(n) ? n.replace(/\./g, "").replace(",", ".") : n.replace(",", "."))
  );
  return lidos.includes(area) ? area : null;
}

/**
 * Item sem trecho literal do briefing não entra. Nome conhecido do escritório volta escrito como o escritório escreve,
 * e a mesma disciplina não entra duas vezes.
 */
export function conferirSaida(saida: Saida, briefing: string, conhecidas: string[]): Rascunho {
  const nomes = new Map(conhecidas.map((n) => [chave(n), n]));
  const vistos = new Set<string>();
  return {
    local: saida.local ? trechoLiteral(briefing, saida.local) : null,
    area_m2: areaNoTexto(saida.area_m2, briefing),
    itens: saida.itens.flatMap((i) => {
      const trecho = trechoLiteral(briefing, i.trecho);
      const id = chave(i.nome);
      if (!trecho || !id || vistos.has(id)) return [];
      vistos.add(id);
      return [
        {
          nome: nomes.get(id) ?? espacos(i.nome).trim(),
          entregaveis: [...new Set((i.entregaveis ?? []).map((e) => espacos(e).trim()).filter(Boolean))],
          trecho,
        },
      ];
    }),
    perguntas: [...new Set(saida.perguntas.map((p) => espacos(p).trim()).filter(Boolean))],
  };
}
