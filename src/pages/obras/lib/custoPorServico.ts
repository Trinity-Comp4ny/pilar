// Em quanto cada serviço (e a obra) termina se o gasto seguir no ritmo de hoje (spec 219).
import type { LinhaOrcado, OrcadoRealizado } from "@/lib/orcadoRealizado";
import { projecaoCusto, type ProjecaoCusto } from "./resumoExecutivo";

export interface Andamento {
  concluidas: number;
  total: number;
}

/** Por que a linha tem (ou não) projeção. Só `projetada` e `pronta` saem do ritmo real. */
type BaseDaProjecao = "projetada" | "pronta" | "inicio" | "sem_tarefas" | "sem_gasto";

export interface CustoServico {
  id: string;
  nome: string;
  caminho: string;
  previsto: number;
  realizado: number;
  /** % das tarefas concluídas; `null` sem tarefa. */
  avanco: number | null;
  gastoPct: number;
  projetado: number;
  /** Projetado − previsto. Positivo = termina acima do previsto. */
  desvio: number;
  base: BaseDaProjecao;
}

export interface CustoDaObra {
  servicos: CustoServico[];
  /** Despesa sem serviço ou em serviço sem previsto. */
  foraDosServicos: number;
  previsto: number;
  /** `null` sem nenhum previsto na obra. */
  projecao: ProjecaoCusto | null;
}

const centavos = (v: number) => Math.round(v * 100);
const avancoExato = (a: Andamento) => (a.total > 0 ? (a.concluidas / a.total) * 100 : 0);

/**
 * O nível em que o orçado foi definido. Desce enquanto os filhos somam o mesmo que o pai; se o pai tem um
 * valor próprio diferente da soma, é ele que vale (igual ao Orçado x realizado) e a leitura para nele.
 */
function linhasComPrevisto(linhas: ReadonlyArray<LinhaOrcado>): LinhaOrcado[] {
  return linhas.flatMap((l) => {
    if (l.previsto <= 0) return [];
    const somaDosFilhos = l.filhos.reduce((a, f) => a + f.previsto, 0);
    return centavos(somaDosFilhos) === centavos(l.previsto) ? linhasComPrevisto(l.filhos) : [l];
  });
}

/** Gasto em nó sem previsto: ninguém orçou, então é custo a mais. */
const gastoSemPrevisto = (linhas: ReadonlyArray<LinhaOrcado>): number =>
  linhas.reduce((a, l) => a + (l.previsto <= 0 ? l.realizado : gastoSemPrevisto(l.filhos)), 0);

function lerServico(l: LinhaOrcado, andamento: Andamento): CustoServico {
  const avanco = avancoExato(andamento);
  const base: BaseDaProjecao =
    andamento.total === 0
      ? "sem_tarefas"
      : l.realizado <= 0
        ? "sem_gasto"
        : avanco >= 100
          ? "pronta"
          : projecaoCusto(l.previsto, l.realizado, avanco)?.extrapolada
            ? "projetada"
            : "inicio";
  // Sem ritmo para medir vale o previsto, ou o que já foi gasto quando passou dele.
  const projetado =
    base === "pronta" || base === "projetada"
      ? (projecaoCusto(l.previsto, l.realizado, avanco)?.projetado ?? l.previsto)
      : Math.max(l.previsto, l.realizado);
  return {
    id: l.no.id,
    nome: l.no.nome,
    caminho: l.caminho,
    previsto: l.previsto,
    realizado: l.realizado,
    avanco: andamento.total > 0 ? Math.round(avanco) : null,
    gastoPct: Math.round((l.realizado / l.previsto) * 100),
    projetado,
    desvio: projetado - l.previsto,
    base,
  };
}

/** Os serviços que mais estouram vêm primeiro; empate mantém a ordem do cronograma. */
export function custoDaObra(
  orcado: OrcadoRealizado,
  andamentoPorNo: ReadonlyMap<string, Andamento>,
  andamentoDaObra: Andamento
): CustoDaObra {
  const servicos = linhasComPrevisto(orcado.raizes)
    .map((l) => lerServico(l, andamentoPorNo.get(l.no.id) ?? { concluidas: 0, total: 0 }))
    .sort((a, b) => b.desvio - a.desvio);
  const previsto = orcado.totalPrevisto;
  const foraDosServicos = orcado.totalRealizado - servicos.reduce((a, s) => a + s.realizado, 0);
  if (previsto <= 0) return { servicos, foraDosServicos, previsto, projecao: null };

  const medidos = servicos.some((s) => s.base === "projetada" || s.base === "pronta");
  // Tarefas fora dos serviços: sem ritmo por serviço, vale o da obra inteira.
  const geral =
    !medidos && orcado.totalRealizado > 0
      ? projecaoCusto(previsto, orcado.totalRealizado, avancoExato(andamentoDaObra))
      : null;
  if (geral?.extrapolada) return { servicos, foraDosServicos, previsto, projecao: geral };

  // Despesa solta pode ser de um serviço já orçado: gasta primeiro o saldo dos que não têm ritmo, e só o que
  // passar dele é custo a mais.
  const semPrevisto = gastoSemPrevisto(orcado.raizes);
  const saldo = servicos
    .filter((s) => s.base !== "projetada" && s.base !== "pronta")
    .reduce((a, s) => a + s.projetado - s.realizado, 0);
  const aMais = semPrevisto + Math.max(0, foraDosServicos - semPrevisto - saldo);
  const projetado = servicos.reduce((a, s) => a + s.projetado, 0) + aMais;
  return {
    servicos,
    foraDosServicos,
    previsto,
    projecao: { projetado, desvio: projetado - previsto, extrapolada: medidos },
  };
}
