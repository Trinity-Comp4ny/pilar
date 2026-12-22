import { normalizar } from "@/lib/ajudaBusca";

/** "Softwares", "software" e "Soft-ware" viram a mesma chave: acento, pontuação e plural em s não contam. */
const chave = (nome: string) =>
  normalizar(nome)
    .replace(/-/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((p) => (p.length > 3 ? p.replace(/s$/, "") : p))
    .join(" ");

/**
 * Pares de cadastros que parecem o mesmo, do menos usado para o mais usado. Só compara nome
 * e grupo (receita não se junta com despesa); quem decide juntar é a pessoa.
 */
export function cadastrosParecidos<T extends { id: string; nome: string; usos: number; tipo?: string }>(
  lista: T[]
): { de: T; para: T }[] {
  const grupos = new Map<string, T[]>();
  for (const c of lista) {
    const k = `${c.tipo ?? ""}|${chave(c.nome)}`;
    grupos.set(k, [...(grupos.get(k) ?? []), c]);
  }
  return [...grupos.values()].flatMap((g) => {
    const [para, ...outros] = [...g].sort((a, b) => b.usos - a.usos);
    return outros.map((de) => ({ de, para }));
  });
}
