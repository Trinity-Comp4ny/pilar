import { nomeFornecedorProposta } from "@/lib/obras";
import type { CotacaoComPropostas } from "@/pages/obras/hooks/useObraCotacoes";

type Cotacao = Pick<CotacaoComPropostas, "quantidade" | "unidade"> & {
  propostas: Array<
    Pick<CotacaoComPropostas["propostas"][number], "quantidade" | "unidade" | "fornecedor" | "fornecedor_nome"> & {
      itens: Array<{ descricao: string; quantidade: number | null; unidade: string | null }>;
    }
  >;
};

const chave = (t: string | null) =>
  (t ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\s.]+/g, " ")
    .trim()
    .toLowerCase();

const medida = (quantidade: number | null, unidade: string | null) => [quantidade, unidade].filter(Boolean).join(" ");
const contarItens = (n: number) => (n === 1 ? "1 item" : `${n} itens`);
const varios = (valores: unknown[]) => new Set(valores).size > 1;

/**
 * Por que as propostas desta cotação não podem ser comparadas só pelo valor. Usa apenas o que foi
 * informado: proposta sem quantidade não acusa diferença. Vazio quer dizer que nada diverge.
 */
export function diferencasDoComparativo({ quantidade, unidade, propostas }: Cotacao): string[] {
  if (propostas.length < 2) return [];
  const avisos: string[] = [];

  const medidas = propostas
    .filter((p) => p.quantidade != null)
    .map((p) => ({ nome: nomeFornecedorProposta(p), q: Number(p.quantidade), u: p.unidade }));
  const listar = medidas.map((m) => `${m.nome}, ${medida(m.q, m.u)}`).join("; ");
  if (varios(medidas.filter((m) => m.u).map((m) => chave(m.u)))) avisos.push(`Unidades diferentes: ${listar}.`);
  else if (varios(medidas.map((m) => m.q))) avisos.push(`Quantidades diferentes: ${listar}.`);
  else if (medidas.length && quantidade != null && medidas[0].q !== Number(quantidade)) {
    avisos.push(
      `O pedido é de ${medida(Number(quantidade), unidade)} e as propostas são de ${medida(medidas[0].q, medidas[0].u)}.`
    );
  }

  const comItens = propostas.filter((p) => p.itens.length > 0);
  if (varios(comItens.map((p) => p.itens.length))) {
    avisos.push(
      `Número de itens diferente: ${comItens.map((p) => `${nomeFornecedorProposta(p)}, ${contarItens(p.itens.length)}`).join("; ")}.`
    );
  }

  const porItem = new Map<string, { descricao: string; unidades: Set<string>; quantidades: Set<number> }>();
  for (const it of comItens.flatMap((p) => p.itens)) {
    const k = chave(it.descricao);
    const atual = porItem.get(k) ?? { descricao: it.descricao, unidades: new Set(), quantidades: new Set() };
    if (it.unidade) atual.unidades.add(chave(it.unidade));
    if (it.quantidade != null) atual.quantidades.add(Number(it.quantidade));
    porItem.set(k, atual);
  }
  const divergentes = [...porItem.values()].filter((i) => i.unidades.size > 1 || i.quantidades.size > 1);
  if (porItem.size > 1 && divergentes.length) {
    const nomes = divergentes.slice(0, 3).map((i) => i.descricao);
    const resto = divergentes.length - nomes.length;
    avisos.push(`Quantidade ou unidade diferente em: ${nomes.join(", ")}${resto ? ` e mais ${resto}` : ""}.`);
  }
  return avisos;
}
