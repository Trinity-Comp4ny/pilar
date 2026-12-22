import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { registrarFalhaDeAcao } from "@/lib/falhaDeQuery";

type Item = { id: string };
type Anterior = { antes: [QueryKey, unknown][] };

const objetoSimples = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && Object.getPrototypeOf(x) === Object.prototype;

const temId = (x: unknown): x is Item => typeof x === "object" && x !== null && typeof (x as Item).id === "string";

/**
 * Mostra a mudança na hora e volta atrás se o servidor recusar (regra 27 do MOVIMENTO.md).
 * Espalhe em `useMutation`, junto do `onSuccess` que invalida:
 *
 *   ...otimista<string>(qc, ["obra_rdo", obraId], (rdo, id) => (rdo.id === id ? null : rdo))
 *
 * `mudar` recebe cada item de toda lista em cache sob a chave e devolve o item, o item
 * alterado, ou `null` para tirá-lo. O que não é item com `id` fica como está.
 * `erro` é o aviso da falha; deixe de fora quando a tela já avisa.
 *
 * Nunca em dinheiro (recebido, pago, valor de contrato): ali a tela espera o servidor.
 */
export function otimista<V, T extends Item = Item>(
  qc: QueryClient,
  chave: QueryKey | ((variaveis: V) => QueryKey),
  mudar: (item: T, variaveis: V) => T | null,
  erro?: string
) {
  const chaveDe = (v: V) => (typeof chave === "function" ? chave(v) : chave);
  return {
    onMutate: async (variaveis: V): Promise<Anterior> => {
      const queryKey = chaveDe(variaveis);
      // Uma busca em andamento traria a lista velha por cima da mudança.
      await qc.cancelQueries({ queryKey });
      const antes = qc.getQueriesData({ queryKey });
      const naLista = (lista: unknown) =>
        !Array.isArray(lista) || !lista.some(temId)
          ? lista
          : lista.flatMap((item) => {
              if (!temId(item)) return [item];
              const novo = mudar(item as T, variaveis);
              return novo === null ? [] : [novo];
            });
      qc.setQueriesData({ queryKey }, (dados: unknown) =>
        // Lista paginada vem dentro de um objeto: `{ clientes: [...], total }`.
        // `Map` e afins ficam intactos.
        objetoSimples(dados)
          ? Object.fromEntries(Object.entries(dados).map(([campo, valor]) => [campo, naLista(valor)]))
          : naLista(dados)
      );
      return { antes };
    },
    onError: (falha: unknown, variaveis: V, contexto: Anterior | undefined) => {
      contexto?.antes.forEach(([queryKey, dados]) => qc.setQueryData(queryKey, dados));
      // Outra ação pode ter terminado no meio: o servidor dá a palavra final.
      void qc.invalidateQueries({ queryKey: chaveDe(variaveis) });
      registrarFalhaDeAcao(falha, variaveis);
      if (erro) toast.error(erro, { description: "Tente de novo." });
    },
  };
}

/** O caso comum: tira da lista o item com o id. */
export const semOItem = <T extends Item>(item: T, id: string): T | null => (item.id === id ? null : item);
