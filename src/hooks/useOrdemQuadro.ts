import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { ORDEM_DO_QUADRO, type KanbanSort, type KanbanSortAccessors } from "@/lib/kanbanSort";
import { ordenarColunaKanban, reposicionar } from "@/lib/kanbanOrdem";

export type Quadro = "tarefas" | "projetos" | "leads" | "obras";

type Linha = { coluna: string; item_id: string; posicao: number };
const PAGINA = 1000;

async function buscarPosicoes(quadro: Quadro): Promise<Linha[]> {
  const linhas: Linha[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await supabase
      .from("kanban_posicoes")
      .select("coluna, item_id, posicao")
      .eq("quadro", quadro)
      .order("coluna")
      .order("item_id")
      .range(de, de + PAGINA - 1);
    if (error) throw error;
    linhas.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGINA) return linhas;
  }
}

type Opcoes<T> = {
  quadro: Quadro;
  sort: KanbanSort;
  setSort: (sort: KanbanSort) => void;
  /** Ordem dos cards que ninguém arrastou ainda. */
  padrao: KanbanSort;
  acessores: KanbanSortAccessors<T>;
  idDe: (item: T) => string;
};

/** A ordem de cards de um quadro, a mesma para toda a empresa. */
export function useOrdemQuadro<T>({ quadro, sort, setSort, padrao, acessores, idDe }: Opcoes<T>) {
  const qc = useQueryClient();
  const chave = useMemo(() => ["kanban-posicoes", quadro] as const, [quadro]);
  const { data } = useQuery({
    queryKey: chave,
    queryFn: () => buscarPosicoes(quadro),
    staleTime: 60 * 1000,
  });

  const porColuna = useMemo(() => {
    const mapa = new Map<string, Map<string, number>>();
    for (const l of data ?? []) {
      const coluna = mapa.get(l.coluna) ?? new Map<string, number>();
      coluna.set(l.item_id, l.posicao);
      mapa.set(l.coluna, coluna);
    }
    return mapa;
  }, [data]);

  const ordenar = useCallback(
    (coluna: string, itens: readonly T[]) =>
      ordenarColunaKanban(itens, idDe, porColuna.get(coluna), sort, padrao, acessores),
    [porColuna, sort, padrao, acessores, idDe]
  );

  /**
   * Guarda o lugar em que o card foi solto. `todos` são os cards da coluna sem filtro,
   * para o que está escondido não perder a vez. Com outra ordenação ligada, o quadro
   * passa para a ordem manual: sem isso o card voltaria para onde a data mandar.
   */
  const soltar = (coluna: string, id: string, antesDe: string | null, todos: readonly T[]) => {
    const posicoes = porColuna.get(coluna);
    const naTela = ordenar(coluna, todos).map(idDe);
    const novas = reposicionar(naTela, id, antesDe, posicoes).map((n) => ({
      coluna,
      item_id: n.id,
      posicao: n.posicao,
    }));
    const trocadas = new Set(novas.map((n) => n.item_id));
    void qc.cancelQueries({ queryKey: chave });
    qc.setQueryData<Linha[]>(chave, (antes = []) => [
      ...antes.filter((l) => l.coluna !== coluna || !trocadas.has(l.item_id)),
      ...novas,
    ]);
    if (sort.key !== "manual") {
      setSort(ORDEM_DO_QUADRO);
      toast("Quadro na ordem manual", { description: "Para voltar, use o botão de ordenar." });
    }
    // A empresa vem do padrão da coluna no banco (a mesma que a RLS exige).
    void supabase
      .from("kanban_posicoes")
      .upsert(
        novas.map((n) => ({ ...n, quadro })),
        { onConflict: "empresa_id,quadro,coluna,item_id" }
      )
      .then(({ error }) => {
        if (!error) return;
        toast.error("Não deu para guardar a posição do card.");
        void qc.invalidateQueries({ queryKey: chave });
      });
  };

  return { ordenar, soltar };
}
