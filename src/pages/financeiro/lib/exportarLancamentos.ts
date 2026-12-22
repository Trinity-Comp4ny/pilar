import { supabase } from "@/integrations/supabase/client";
import { filtersToRpcArgs, type LancamentosFilters } from "../components/lancamentosFilters";
import { situacaoDoLancamento } from "../components/lancamentosRows";
import type { Lancamento } from "../hooks/useLancamentosUnified";

/** Limite de linhas por resposta da API (`max_rows`). */
const POR_VEZ = 1000;

/** Tudo o que o filtro da tela alcança, não só as páginas já roladas. Mais antigo primeiro. */
export async function buscarParaExportar(filters: LancamentosFilters): Promise<Lancamento[]> {
  const args = filtersToRpcArgs(filters);
  const todos: Lancamento[] = [];
  for (;;) {
    const { data, error } = await supabase.rpc("get_lancamentos_pagina", {
      ...args,
      p_sort_key: "data",
      p_sort_dir: "asc",
      p_limit: POR_VEZ,
      p_offset: todos.length,
    });
    if (error) throw error;
    const pagina = (data ?? []) as unknown as Lancamento[];
    todos.push(...pagina);
    if (pagina.length < POR_VEZ) return todos;
  }
}

const TIPO = { receita: "Receita", despesa: "Despesa", transferencia: "Transferência" } as const;

const COLUNAS = [
  { titulo: "Vencimento", largura: 12 },
  { titulo: "Pago ou recebido em", largura: 19 },
  { titulo: "Tipo", largura: 14 },
  { titulo: "Descrição", largura: 40 },
  { titulo: "Cliente ou fornecedor", largura: 30 },
  { titulo: "Categoria", largura: 24 },
  { titulo: "Projeto", largura: 30 },
  { titulo: "Valor", largura: 14 },
  { titulo: "Situação", largura: 12 },
  { titulo: "Conta", largura: 20 },
  { titulo: "Forma de pagamento", largura: 20 },
  { titulo: "Nota fiscal", largura: 16 },
  { titulo: "Parcela", largura: 9 },
  { titulo: "Competência", largura: 12 },
  { titulo: "Juros", largura: 12 },
  { titulo: "Multa", largura: 12 },
  { titulo: "Desconto", largura: 12 },
  { titulo: "Observação", largura: 40 },
];
const DATAS = ["Vencimento", "Pago ou recebido em", "Competência"];
const DINHEIRO = ["Valor", "Juros", "Multa", "Desconto"];

/** Dias desde 30/12/1899, como o Excel guarda data: sem fuso, o dia nunca muda. */
const dataExcel = (iso: string | null | undefined): number | null =>
  iso ? Math.round((Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000) : null;

type CelulaExport = string | number | null;

export function linhasParaExportar(lancamentos: Lancamento[]): CelulaExport[][] {
  return [
    COLUNAS.map((c) => c.titulo),
    ...lancamentos.map((l) => [
      dataExcel(l.data_vencimento),
      dataExcel(l.data_efetivacao),
      TIPO[l.tipo],
      l.descricao,
      l.contraparte_nome,
      l.categoria_nome,
      l.projeto_nome,
      Number(l.valor ?? 0),
      situacaoDoLancamento(l).rotulo,
      l.conta_nome ?? (l.cartao_id ? "Cartão de crédito" : null),
      l.forma_pagamento,
      l.nota_fiscal ?? null,
      l.parcela_numero && l.parcela_total && l.parcela_total > 1 ? `${l.parcela_numero} de ${l.parcela_total}` : null,
      dataExcel(l.data_competencia),
      Number(l.juros ?? 0) || null,
      Number(l.multa ?? 0) || null,
      Number(l.desconto ?? 0) || null,
      l.observacao ?? null,
    ]),
  ];
}

/** Monta o Excel com data e valor de verdade: dá para somar, filtrar e ordenar sem converter nada. */
export async function montarPlanilha(lancamentos: Lancamento[]) {
  const XLSX = await import("xlsx");
  const folha = XLSX.utils.aoa_to_sheet(linhasParaExportar(lancamentos));
  COLUNAS.forEach(({ titulo }, c) => {
    const formato = DATAS.includes(titulo) ? "dd/mm/yyyy" : DINHEIRO.includes(titulo) ? "#,##0.00" : null;
    if (!formato) return;
    for (let r = 1; r <= lancamentos.length; r++) {
      const celula = folha[XLSX.utils.encode_cell({ r, c })];
      if (celula) celula.z = formato;
    }
  });
  folha["!cols"] = COLUNAS.map((c) => ({ wch: c.largura }));
  folha["!autofilter"] = {
    ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: lancamentos.length, c: COLUNAS.length - 1 } }),
  };
  const livro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(livro, folha, "Lançamentos");
  return { XLSX, livro };
}

/** Baixa o Excel do recorte atual. Devolve quantos lançamentos foram; zero não gera arquivo. */
export async function exportarLancamentos(filters: LancamentosFilters, nome: string): Promise<number> {
  const lancamentos = await buscarParaExportar(filters);
  if (lancamentos.length === 0) return 0;
  const { XLSX, livro } = await montarPlanilha(lancamentos);
  XLSX.writeFile(livro, nome);
  return lancamentos.length;
}
