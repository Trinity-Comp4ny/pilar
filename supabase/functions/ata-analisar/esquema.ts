import { z } from "../_shared/schemas.ts";

export const CATEGORIAS = [
  "interferencia",
  "divergencia",
  "falta_informacao",
  "graficacao",
  "definicao",
  "pedido_cliente",
] as const;
const PRIORIDADES = ["critica", "alta", "media", "baixa"] as const;

/** O que o modelo devolve. Referência é número da lista mandada no prompt, nunca id nem nome. */
export const SaidaSchema = z.object({
  itens: z
    .array(
      z.object({
        tipo: z.enum(["pendencia", "decisao", "pergunta"]),
        titulo: z.string().min(1).max(200),
        trecho: z.string().max(1000).default(""),
        categoria: z.enum(CATEGORIAS).nullish().catch(null),
        prioridade: z.enum(PRIORIDADES).nullish().catch(null),
        disciplinas: z.array(z.number().int()).nullish(),
        responsavel: z.number().int().nullish(),
        prazo: z.string().nullish(),
        parecido: z.number().int().nullish(),
      })
    )
    .max(60)
    .default([]),
});
export type Saida = z.infer<typeof SaidaSchema>;

export interface Referencias {
  disciplinas: { id: string; nome: string }[];
  pessoas: { id: string; nome: string }[];
  apontamentos: { id: string; numero: number; titulo: string }[];
}

export interface ItemConferido {
  tipo: "pendencia" | "decisao" | "pergunta";
  titulo: string;
  trecho: string;
  categoria: string | null;
  prioridade: string | null;
  disciplinas: string[];
  responsavel_id: string | null;
  prazo: string | null;
  parecido_id: string | null;
}

const espacos = (t: string) => t.replace(/\s+/g, " ");

/** Acha o trecho na ata tolerando só espaço e quebra de linha, e devolve o pedaço exatamente como está lá. */
export function trechoLiteral(texto: string, trecho: string): string | null {
  const alvo = espacos(trecho).trim();
  if (alvo.length < 8) return null;
  const padrao = alvo
    .split(" ")
    .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s+");
  const achado = texto.match(new RegExp(padrao, "i"))?.[0];
  return achado ? achado.slice(0, 600) : null;
}

const dataValida = (d: string | null | undefined) => {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const lida = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(lida.getTime()) && lida.toISOString().startsWith(d) ? d : null;
};

/**
 * Sem trecho literal não há sugestão. Referência fora da lista vira "a definir", e o mesmo trecho não entra duas vezes
 * no mesmo tipo.
 */
export function conferirSaida(saida: Saida, texto: string, ref: Referencias): ItemConferido[] {
  const vistos = new Set<string>();
  return saida.itens.flatMap((i): ItemConferido[] => {
    const trecho = trechoLiteral(texto, i.trecho);
    if (!trecho) return [];
    const chave = `${i.tipo}|${trecho.toLowerCase()}`;
    if (vistos.has(chave)) return [];
    vistos.add(chave);
    const pendencia = i.tipo === "pendencia";
    return [
      {
        tipo: i.tipo,
        titulo: espacos(i.titulo).trim(),
        trecho,
        categoria: pendencia ? (i.categoria ?? "definicao") : null,
        prioridade: pendencia ? (i.prioridade ?? "media") : null,
        disciplinas: pendencia
          ? [...new Set((i.disciplinas ?? []).flatMap((n) => ref.disciplinas[n - 1]?.id ?? []))]
          : [],
        responsavel_id: pendencia ? (ref.pessoas[(i.responsavel ?? 0) - 1]?.id ?? null) : null,
        prazo: pendencia ? dataValida(i.prazo) : null,
        parecido_id: pendencia ? (ref.apontamentos.find((a) => a.numero === i.parecido)?.id ?? null) : null,
      },
    ];
  });
}
