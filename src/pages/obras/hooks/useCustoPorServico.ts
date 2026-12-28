import { useMemo } from "react";
import { realizadoPorEtapa, SEM_ETAPA } from "@/lib/obras";
import { montarOrcadoRealizado } from "@/lib/orcadoRealizado";
import { custoDaObra, type Andamento, type CustoDaObra } from "@/pages/obras/lib/custoPorServico";
import { montarArvoreCronograma, type NoArvore } from "@/pages/obras/lib/obraArvore";
import { useObraConta } from "./useObraConta";
import { useObraFrentes } from "./useObraFrentes";
import { useObraOrcamento } from "./useObraOrcamento";
import { useObraTarefas } from "./useObraTarefas";

/**
 * Custo final por serviço, a mesma conta no Financeiro e na Visão geral. `undefined` enquanto alguma parte
 * não chegou: previsto sem gasto (ou sem tarefa) daria um número errado. Sem `obraId` não consulta nada.
 */
export function useCustoPorServico(obraId: string | undefined) {
  const nos = useObraFrentes(obraId);
  const tarefas = useObraTarefas(obraId);
  const orcamentos = useObraOrcamento(obraId);
  const conta = useObraConta(obraId);

  const data = useMemo((): CustoDaObra | undefined => {
    if (!nos.data || !tarefas.data || !orcamentos.data || !conta.data) return undefined;
    const previsto = new Map(orcamentos.data.map((o) => [o.obra_frente_id, Number(o.valor_previsto)]));
    const realizado = realizadoPorEtapa(conta.data);
    const andamento = new Map<string, Andamento>();
    const anotar = (a: NoArvore) => {
      andamento.set(a.no.id, { concluidas: a.concluidas, total: a.total });
      a.filhos.forEach(anotar);
    };
    montarArvoreCronograma(nos.data, tarefas.data).fases.forEach(anotar);
    return custoDaObra(montarOrcadoRealizado(nos.data, previsto, realizado, realizado[SEM_ETAPA] ?? 0), andamento, {
      concluidas: tarefas.data.filter((t) => t.status === "concluida").length,
      total: tarefas.data.length,
    });
  }, [nos.data, tarefas.data, orcamentos.data, conta.data]);

  const consultas = [nos, tarefas, orcamentos, conta];
  return {
    data,
    isError: !data && consultas.some((c) => c.isError),
    refetch: () => consultas.filter((c) => c.isError).forEach((c) => void c.refetch()),
  };
}
