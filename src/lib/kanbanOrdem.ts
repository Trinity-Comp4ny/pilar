// Ordem manual dos quadros Kanban (SPEC 122): cada card tem um número por coluna e a
// coluna é lida do menor para o maior. Entre dois vizinhos, o card solto fica na média,
// então quase sempre uma linha gravada basta.
import { ordenarKanban, type KanbanSort, type KanbanSortAccessors } from "@/lib/kanbanSort";

const PASSO = 1000;
const FOLGA_MINIMA = 1e-6;

/** Posições de uma coluna: id do card → número. */
export type Posicoes = ReadonlyMap<string, number>;

/**
 * Ordena a coluna para mostrar. Na ordem do quadro, card sem posição (novo, ou de coluna
 * que ninguém arrastou) vai para o fim, na ordem padrão da tela.
 */
export function ordenarColunaKanban<T>(
  itens: readonly T[],
  idDe: (item: T) => string,
  posicoes: Posicoes | undefined,
  sort: KanbanSort,
  padrao: KanbanSort,
  acessores: KanbanSortAccessors<T>
): T[] {
  if (sort.key !== "manual") return ordenarKanban(itens, sort, acessores);
  const base = ordenarKanban(itens, padrao, acessores);
  if (!posicoes?.size) return base;
  const posicao = (item: T) => posicoes.get(idDe(item)) ?? Number.POSITIVE_INFINITY;
  return base.sort((a, b) => {
    const pa = posicao(a);
    const pb = posicao(b);
    return pa === pb ? 0 : pa - pb;
  });
}

/**
 * O que gravar para `id` ficar antes de `antesDe` (`null` = no fim). `coluna` são os ids
 * na ordem em que estão na tela. Vizinho sem posição ou sem espaço renumera a coluna.
 */
export function reposicionar(
  coluna: readonly string[],
  id: string,
  antesDe: string | null,
  posicoes: Posicoes | undefined
): { id: string; posicao: number }[] {
  const resto = coluna.filter((c) => c !== id);
  const achado = antesDe === null ? -1 : resto.indexOf(antesDe);
  const indice = achado < 0 ? resto.length : achado;
  const anterior = indice > 0 ? posicoes?.get(resto[indice - 1]) : undefined;
  const proximo = indice < resto.length ? posicoes?.get(resto[indice]) : undefined;

  if (indice === 0) return [{ id, posicao: proximo === undefined ? PASSO : proximo - PASSO }];
  if (anterior !== undefined) {
    if (proximo === undefined) return [{ id, posicao: anterior + PASSO }];
    if (proximo - anterior > FOLGA_MINIMA) return [{ id, posicao: (anterior + proximo) / 2 }];
  }
  const nova = [...resto.slice(0, indice), id, ...resto.slice(indice)];
  return nova.map((c, i) => ({ id: c, posicao: (i + 1) * PASSO }));
}

/**
 * Coluna arrastada de `de` para `para`: redistribui as ordens que já existem na sequência nova
 * e devolve só o que mudou.
 */
export function reordenarColunas(
  colunas: { id: string; ordem: number }[],
  de: number,
  para: number
): { id: string; ordem: number }[] {
  const lista = [...colunas].sort((a, b) => a.ordem - b.ordem);
  if (de === para || !lista[de] || !lista[para]) return [];
  const ordens = lista.map((c) => c.ordem);
  const [movida] = lista.splice(de, 1);
  lista.splice(para, 0, movida);
  return lista.flatMap((c, i) => (c.ordem === ordens[i] ? [] : [{ id: c.id, ordem: ordens[i] }]));
}
