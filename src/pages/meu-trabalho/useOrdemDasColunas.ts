import { toast } from "sonner";
import { reordenarColunas } from "@/lib/kanbanOrdem";

type Par = { id: string; ordem: number };

/** Reordenar as colunas do quadro de tarefas: pelo menu (uma casa) ou arrastando. */
export function useOrdemDasColunas(colunas: Par[], reordenar: { mutateAsync: (pares: Par[]) => Promise<unknown> }) {
  const gravar = async (pares: Par[]) => {
    if (pares.length === 0) return;
    try {
      await reordenar.mutateAsync(pares);
    } catch {
      toast.error("Não deu para reordenar as colunas.");
    }
  };

  const arrastarEtapa = (de: number, para: number) => gravar(reordenarColunas(colunas, de, para));

  // Pelo menu: troca a ordem com a vizinha.
  const reordenarEtapa = (id: string, dir: -1 | 1) => {
    const lista = [...colunas].sort((a, b) => a.ordem - b.ordem);
    const i = lista.findIndex((c) => c.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= lista.length) return Promise.resolve();
    return gravar([
      { id: lista[i].id, ordem: lista[j].ordem },
      { id: lista[j].id, ordem: lista[i].ordem },
    ]);
  };

  return { reordenarEtapa, arrastarEtapa };
}
