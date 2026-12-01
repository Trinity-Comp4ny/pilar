import { duracaoEfetiva } from "@/lib/fluxoCascata";
import type { FluxoDisciplinaTemplate } from "@/types/fluxoDisciplinas";
import { resolverDependencias, validarDependenciasFluxo, type ProblemaDependenciaFluxo } from "./fluxoGrafo";

/** Identidade local de uma disciplina no modelo; independente do nome e do projeto. */
export interface DisciplinaModeloPrazo extends FluxoDisciplinaTemplate {
  key: string;
  dependeDe?: string[];
}

export interface PrazoDisciplinaModelo {
  key: string;
  duracaoDiasUteis: number | null;
  inicioDiasUteis: number | null;
  fimDiasUteis: number | null;
  folgaDiasUteis: number | null;
}

export interface PrazoModeloFluxo {
  /** Zero disciplinas não constitui um prazo contratual. */
  estado: "vazio" | "invalido" | "incompleto" | "completo";
  duracaoTotalDiasUteis: number | null;
  disciplinas: PrazoDisciplinaModelo[];
  semDuracao: string[];
  bloqueadas: string[];
  caminhoCritico: string[];
  problemas: ProblemaDependenciaFluxo[];
}

/**
 * A régua atual é de dias úteis inteiros (spec 071). Checklist sem prazo pode
 * representar uma tarefa curta. Prazo negativo, fracionário ou não finito
 * não deve ser arredondado nem mascarado pela soma de outras tarefas.
 */
function duracaoValida(disciplina: DisciplinaModeloPrazo): number | null {
  const diasChecklist = (disciplina.checklist_padrao ?? []).map((item) => item.duracao_dias_uteis);
  for (const dias of diasChecklist) {
    if (dias !== undefined && (!Number.isSafeInteger(dias) || dias < 0)) return null;
  }

  const duracao = duracaoEfetiva(disciplina);
  if (duracao === undefined || !Number.isSafeInteger(duracao) || duracao <= 0) return null;
  return duracao;
}

/**
 * Prazo relativo do modelo (spec 162, fase 3). Não usa datas do projeto nem
 * altera o template. Mantém a passagem no mesmo marco da cascata atual:
 * uma sucessora começa ao terminar a sua última predecessora.
 *
 * Só fornece duração total, caminho crítico e folgas se o grafo inteiro
 * estiver completo. Enquanto faltar duração, preserva as previsões parciais
 * das disciplinas independentes e indica quais sucessoras estão bloqueadas.
 */
export function calcularPrazoModeloFluxo(modelo: readonly DisciplinaModeloPrazo[]): PrazoModeloFluxo {
  const resultado: PrazoModeloFluxo = {
    estado: "vazio",
    duracaoTotalDiasUteis: null,
    disciplinas: [],
    semDuracao: [],
    bloqueadas: [],
    caminhoCritico: [],
    problemas: [],
  };
  if (modelo.length === 0) return resultado;

  const nos = modelo.map((disciplina) => ({
    key: disciplina.key,
    coluna: disciplina.ordem,
    dependeDe: disciplina.dependeDe,
  }));
  const validacao = validarDependenciasFluxo(nos);
  if (!validacao.valido) {
    resultado.estado = "invalido";
    resultado.problemas = validacao.problemas;
    return resultado;
  }

  const deps = resolverDependencias(nos);
  const modeloPorKey = new Map(modelo.map((disciplina) => [disciplina.key, disciplina]));
  const porKey = new Map<string, PrazoDisciplinaModelo>();
  const determinantes = new Map<string, string>();
  const sucessoras = new Map<string, string[]>();
  for (const no of nos) {
    sucessoras.set(no.key, []);
  }

  let ultimoNo: string | undefined;
  let maiorFim = 0;
  for (const key of validacao.ordemTopologica) {
    const duracao = duracaoValida(modeloPorKey.get(key)!);
    let inicio: number | null = 0;
    let determinante: string | undefined;
    for (const dep of deps[key]) {
      sucessoras.get(dep)!.push(key);
      const fimDep = porKey.get(dep)!.fimDiasUteis;
      if (fimDep === null) {
        inicio = null;
      } else if (inicio !== null && fimDep > inicio) {
        inicio = fimDep;
        determinante = dep;
      }
    }

    if (duracao === null) resultado.semDuracao.push(key);
    if (inicio === null) resultado.bloqueadas.push(key);
    const fim = inicio === null || duracao === null ? null : inicio + duracao;
    porKey.set(key, {
      key,
      duracaoDiasUteis: duracao,
      inicioDiasUteis: inicio,
      fimDiasUteis: fim,
      folgaDiasUteis: null,
    });
    if (determinante) determinantes.set(key, determinante);
    if (fim !== null && fim > maiorFim) {
      maiorFim = fim;
      ultimoNo = key;
    }
  }

  resultado.disciplinas = modelo.map((disciplina) => porKey.get(disciplina.key)!);
  if (resultado.semDuracao.length > 0 || resultado.bloqueadas.length > 0) {
    resultado.estado = "incompleto";
    return resultado;
  }

  resultado.estado = "completo";
  resultado.duracaoTotalDiasUteis = maiorFim;
  const iniciosTardios = new Map<string, number>();
  for (const key of [...validacao.ordemTopologica].reverse()) {
    const prazo = porKey.get(key)!;
    let fimTardio = maiorFim;
    for (const sucessora of sucessoras.get(key)!) {
      fimTardio = Math.min(fimTardio, iniciosTardios.get(sucessora)!);
    }
    const inicioTardio = fimTardio - prazo.duracaoDiasUteis!;
    iniciosTardios.set(key, inicioTardio);
    prazo.folgaDiasUteis = inicioTardio - prazo.inicioDiasUteis!;
  }

  // Pode haver vários caminhos críticos; a folga zero identifica todos os nós
  // críticos. Retornamos um caminho determinístico para a primeira visualização.
  let cursor = ultimoNo;
  while (cursor !== undefined) {
    resultado.caminhoCritico.unshift(cursor);
    cursor = determinantes.get(cursor);
  }
  return resultado;
}
