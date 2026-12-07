import { formatDateLocal } from "@/lib/businessDays";
import { dataInicioPadraoFluxo, planejarAplicacaoFluxo, type PlanoAplicacaoFluxo } from "@/lib/fluxoCascata";
import type { FluxoDisciplinaTemplate } from "@/types/fluxoDisciplinas";

export interface DisciplinaDoProjeto {
  id: string;
  nome: string;
  ordem_etapa: number | null;
  status: string | null;
  etapa_manual: boolean;
}

export interface MudancaDeEtapa {
  id: string;
  nome: string;
  de: number | null;
  para: number;
}

export interface PlanoDoProjeto {
  plano: PlanoAplicacaoFluxo;
  mudancas: MudancaDeEtapa[];
  mantidas: MudancaDeEtapa[];
  concluido: boolean;
  temAlgo: boolean;
}

/** O que mudaria no projeto se ele recebesse o fluxo de hoje. Concluídos e ajustes à mão ficam como estão. */
export function planoDoProjeto(
  fluxo: FluxoDisciplinaTemplate[],
  projeto: { data_inicio: string | null; status: string | null },
  disciplinas: DisciplinaDoProjeto[]
): PlanoDoProjeto {
  // Projeto concluído não é alterado.
  if (projeto.status === "Concluído") {
    return { plano: { novas: [], encaixadas: [] }, mudancas: [], mantidas: [], concluido: true, temAlgo: false };
  }
  const { novas, encaixadas } = planejarAplicacaoFluxo(
    fluxo,
    disciplinas,
    dataInicioPadraoFluxo(projeto.data_inicio ?? undefined, formatDateLocal(new Date()))
  );
  const porId = new Map(disciplinas.map((d) => [d.id, d]));
  const movidas: typeof encaixadas = [];
  const mudancas: MudancaDeEtapa[] = [];
  const mantidas: MudancaDeEtapa[] = [];
  for (const e of encaixadas) {
    const atual = porId.get(e.id);
    if (!atual || atual.ordem_etapa === e.ordem_etapa) continue;
    const linha = { id: e.id, nome: e.nome, de: atual.ordem_etapa, para: e.ordem_etapa };
    if (atual.etapa_manual || atual.status === "Concluído") {
      mantidas.push(linha);
      continue;
    }
    movidas.push(e);
    mudancas.push(linha);
  }
  return {
    plano: { novas, encaixadas: movidas },
    mudancas,
    mantidas,
    concluido: false,
    temAlgo: novas.length > 0 || movidas.length > 0,
  };
}
