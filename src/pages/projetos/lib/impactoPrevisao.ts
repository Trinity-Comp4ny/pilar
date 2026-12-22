import type { SucessoraReprogramada } from "@/hooks/useConfirmacoes";
import type { DisciplinaResponsavel } from "@/types/projetos";
import { diasUteisEntre, projetarFluxo, statusNoFluxo, type ProjecaoFluxo } from "./fluxoGrafo";

/** Entrega estimada contra o prazo do contrato. Só um dos dois lados é maior que zero. */
export type FolgaContrato = { folga: number; atraso: number };

type Sucessora = SucessoraReprogramada & { nome: string; inicioAtual?: string; fimAtual: string };

export interface ImpactoPrevisao {
  /** Disciplinas que ainda não começaram e são empurradas por esta mudança. */
  sucessoras: Sucessora[];
  entregaAntes?: string;
  entregaDepois?: string;
}

function projetar(disciplinas: DisciplinaResponsavel[], hoje: string): ProjecaoFluxo {
  const nos = disciplinas.flatMap((d) =>
    d.id && d.etapa != null
      ? [
          {
            key: d.id,
            coluna: d.etapa,
            status: statusNoFluxo(d, hoje),
            dataInicio: d.data_inicio,
            dataPrevisao: d.data_previsao,
            dataFinal: d.data_final,
          },
        ]
      : []
  );
  return projetarFluxo(nos, hoje);
}

/** Última data prevista: o fluxo projetado mais as disciplinas avulsas, que não dependem de ninguém. */
function entrega(disciplinas: DisciplinaResponsavel[], projecao: ProjecaoFluxo, hoje: string): string | undefined {
  const fins = disciplinas.flatMap((d) => {
    if (d.id && d.etapa != null) return projecao.porNo[d.id]?.fimEstimado ?? [];
    if (d.data_final) return d.data_final;
    if (!d.data_previsao) return [];
    return d.data_previsao < hoje && d.status !== "Pausada" ? hoje : d.data_previsao;
  });
  return fins.sort().at(-1);
}

export function entregaEstimada(disciplinas: DisciplinaResponsavel[], hoje: string): string | undefined {
  return entrega(disciplinas, projetar(disciplinas, hoje), hoje);
}

/** O que acontece com o resto do projeto se a disciplina passar a terminar em `previsao`. Não grava nada. */
export function calcularImpacto(
  disciplinas: DisciplinaResponsavel[],
  disciplinaId: string,
  previsao: string,
  hoje: string
): ImpactoPrevisao {
  const novas = disciplinas.map((d) => (d.id === disciplinaId ? { ...d, data_previsao: previsao } : d));
  const antes = projetar(disciplinas, hoje);
  const depois = projetar(novas, hoje);

  const sucessoras = disciplinas.flatMap((d): Sucessora[] => {
    if (!d.id || d.id === disciplinaId || !d.data_previsao) return [];
    const novo = depois.porNo[d.id];
    // O atraso que já existia não é culpa desta previsão.
    if (!novo?.inicioEstimado || !novo.fimEstimado || novo.fimEstimado <= (antes.porNo[d.id]?.fimEstimado ?? "")) {
      return [];
    }
    return [
      {
        id: d.id,
        nome: d.disciplina,
        inicio: novo.inicioEstimado,
        fim: novo.fimEstimado,
        inicioAtual: d.data_inicio,
        fimAtual: d.data_previsao,
      },
    ];
  });

  return {
    sucessoras,
    entregaAntes: entrega(disciplinas, antes, hoje),
    entregaDepois: entrega(novas, depois, hoje),
  };
}

export function folgaDoContrato(entregaPrevista: string, contrato: string): FolgaContrato {
  return { folga: diasUteisEntre(entregaPrevista, contrato), atraso: diasUteisEntre(contrato, entregaPrevista) };
}
