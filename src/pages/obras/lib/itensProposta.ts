/** Rascunho de um item da proposta: tudo texto, como está no campo. */
export type ItemDraft = {
  descricao: string;
  quantidade: string;
  unidade: string;
  preco_unitario: string;
  valor_total: string;
};

type ItemLike = {
  descricao: string;
  quantidade?: number | null;
  unidade?: string | null;
  preco_unitario?: number | null;
  valor_total?: number | null;
};

export const toItemDraft = (it: ItemLike): ItemDraft => ({
  descricao: it.descricao,
  quantidade: it.quantidade != null ? String(it.quantidade) : "",
  unidade: it.unidade ?? "",
  preco_unitario: it.preco_unitario != null ? String(it.preco_unitario) : "",
  valor_total: it.valor_total != null ? String(it.valor_total) : "",
});

export const linhaVazia = (): ItemDraft => ({
  descricao: "",
  quantidade: "",
  unidade: "",
  preco_unitario: "",
  valor_total: "",
});
