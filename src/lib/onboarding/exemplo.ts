import { addBusinessDays, formatDateLocal, isBusinessDay, parseDateLocal } from "@/lib/businessDays";
import { calcularDatasFluxo, duracaoEfetiva } from "@/lib/fluxoCascata";
import type { FluxoDisciplinaTemplate } from "@/types/fluxoDisciplinas";

/**
 * Projeto de exemplo já em andamento (SPEC 198), montado com o fluxo do próprio escritório.
 * Sem valor nem cliente: exemplo não entra no dinheiro.
 */

/** O banco só cala avisos do exemplo enquanto ele tem este nome (migration 20261271000000). */
export const NOME_DO_EXEMPLO = "Projeto de exemplo";

interface DisciplinaDoExemplo {
  nome: string;
  ordem_etapa: number;
  status: "Concluído" | "Em Andamento" | "Não Iniciado";
  data_inicio: string;
  data_fim: string;
  data_fim_real: string | null;
  tarefas: { texto: string; duracao_dias_uteis: number; concluido: boolean }[];
}

export interface ProjetoDeExemplo {
  data_inicio: string;
  data_previsao: string;
  disciplinas: DisciplinaDoExemplo[];
}

/** Dias úteis já trabalhados na etapa seguinte à primeira. */
const DIAS_NA_SEGUNDA_ETAPA = 4;

/**
 * A primeira etapa pronta e a segunda no começo (com uma etapa só, metade do caminho). O que falta tem
 * prazo de hoje em diante: o exemplo nunca nasce atrasado.
 */
export function montarExemplo(disciplinas: FluxoDisciplinaTemplate[], hoje: string): ProjetoDeExemplo | null {
  if (disciplinas.length === 0) return null;
  const etapas = [...new Set(disciplinas.map((d) => d.ordem))].sort((a, b) => a - b);
  const duracaoDaEtapa = (ordem: number) =>
    Math.max(...disciplinas.filter((d) => d.ordem === ordem).map((d) => duracaoEfetiva(d) ?? 0));
  const andados =
    etapas.length > 1 ? duracaoDaEtapa(etapas[0]) + DIAS_NA_SEGUNDA_ETAPA : Math.floor(duracaoDaEtapa(etapas[0]) / 2);

  const inicio = diasUteisAntes(hoje, andados);
  const datas = calcularDatasFluxo(disciplinas, inicio);

  let comecoDaEtapa = 0;
  const comeco = new Map(
    etapas.map((ordem) => {
      const aqui = comecoDaEtapa;
      comecoDaEtapa += duracaoDaEtapa(ordem);
      return [ordem, aqui];
    })
  );

  const itens = disciplinas.map((d, i): DisciplinaDoExemplo => {
    const trabalhados = andados - (comeco.get(d.ordem) ?? 0);
    let acumulado = 0;
    const tarefas = (d.checklist_padrao ?? []).map((t) => {
      const duracao = t.duracao_dias_uteis ?? 0;
      acumulado += duracao;
      return { texto: t.texto, duracao_dias_uteis: duracao, concluido: acumulado <= trabalhados };
    });
    const pronta = tarefas.length > 0 && tarefas.every((t) => t.concluido);
    const data_inicio = datas[i].data_inicio ?? inicio;
    const data_fim = datas[i].data_previsao ?? data_inicio;
    return {
      nome: d.nome,
      ordem_etapa: d.ordem,
      status: pronta ? "Concluído" : trabalhados > 0 ? "Em Andamento" : "Não Iniciado",
      data_inicio,
      data_fim,
      data_fim_real: pronta ? data_fim : null,
      tarefas,
    };
  });

  return {
    data_inicio: inicio,
    data_previsao: itens.reduce((maior, d) => (d.data_fim > maior ? d.data_fim : maior), hoje),
    disciplinas: itens,
  };
}

/** O último dia útil de início em que `dias` úteis depois já chegaram, sem passar de hoje. */
function diasUteisAntes(hoje: string, dias: number): string {
  const data = parseDateLocal(hoje);
  while (!isBusinessDay(data) || formatDateLocal(addBusinessDays(data, dias)) > hoje) data.setDate(data.getDate() - 1);
  return formatDateLocal(data);
}
