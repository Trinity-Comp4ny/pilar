import type { QueryClient, QueryKey } from "@tanstack/react-query";

type ComOrdem = { id: string; ordem: number };

/**
 * Coluna arrastada: a nova ordem aparece na hora, sem voltar ao lugar antigo enquanto o banco
 * responde. Se falhar, desfaz. Espalhar nas opções do `useMutation` que grava a ordem.
 */
export function ordemOtimista(qc: QueryClient, queryKey: QueryKey) {
  return {
    onMutate: async (pares: ComOrdem[]) => {
      await qc.cancelQueries({ queryKey });
      const antes = qc.getQueriesData<ComOrdem[]>({ queryKey });
      const novas = new Map(pares.map((p) => [p.id, p.ordem]));
      qc.setQueriesData<ComOrdem[]>({ queryKey }, (lista) =>
        lista?.map((c) => ({ ...c, ordem: novas.get(c.id) ?? c.ordem })).sort((a, b) => a.ordem - b.ordem)
      );
      return { antes };
    },
    onError: (_erro: unknown, _pares: ComOrdem[], contexto?: { antes: [QueryKey, ComOrdem[] | undefined][] }) => {
      contexto?.antes.forEach(([chave, dados]) => qc.setQueryData(chave, dados));
    },
    onSettled: () => qc.invalidateQueries({ queryKey }),
  };
}
