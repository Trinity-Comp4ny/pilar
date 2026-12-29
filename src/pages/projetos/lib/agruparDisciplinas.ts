import type { Evidencia } from "@/hooks/useConfirmacoes";
import { getDiscDeadlineStatus, getResponsaveisList, type DisciplinaResponsavel, type Projeto } from "@/types/projetos";

export type AgrupamentoDisciplina = "responsavel" | "projeto" | "prazo" | "disciplina";
export type LinhaDisciplina = { projeto: Projeto; disciplina: DisciplinaResponsavel };
export type GrupoDisciplinas = {
  id: string;
  titulo: string;
  concluidas: number;
  atrasadas: number;
  linhas: LinhaDisciplina[];
};

/** Recortes rápidos por disciplina aberta. */
export type RecorteDisciplina = "todas" | "atrasadas" | "arquivo_novo" | "sem_confirmacao";

export const estaConcluida = (d: DisciplinaResponsavel) => d.status === "Concluído" || !!d.data_final;
const estaAtrasada = (d: DisciplinaResponsavel) => getDiscDeadlineStatus(d)?.status_data === "em_atraso";

export function noRecorte(d: DisciplinaResponsavel, recorte: RecorteDisciplina, e: Evidencia | undefined): boolean {
  if (recorte === "todas") return true;
  if (estaConcluida(d)) return false;
  if (recorte === "atrasadas") return estaAtrasada(d);
  if (recorte === "arquivo_novo") return !!e?.arquivo_sem_resposta;
  return !!e?.sem_confirmacao;
}

const SEM_RESPONSAVEL = "Sem responsável";

function faixaDePrazo(d: DisciplinaResponsavel, hoje: Date): { ordem: number; titulo: string } {
  if (estaConcluida(d)) return { ordem: 5, titulo: "Concluídas" };
  if (!d.data_previsao) return { ordem: 4, titulo: "Sem prazo" };
  if (estaAtrasada(d)) return { ordem: 0, titulo: "Atrasadas" };
  const inicio = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime();
  const dias = Math.round((new Date(`${d.data_previsao.slice(0, 10)}T00:00:00`).getTime() - inicio) / 86_400_000);
  if (dias <= 7) return { ordem: 1, titulo: "Próximos 7 dias" };
  return dias <= 30 ? { ordem: 2, titulo: "Próximos 30 dias" } : { ordem: 3, titulo: "Depois" };
}

/** Prazo mais perto primeiro; sem prazo e concluída por último. */
function porPrazo(a: LinhaDisciplina, b: LinhaDisciplina): number {
  return (
    Number(estaConcluida(a.disciplina)) - Number(estaConcluida(b.disciplina)) ||
    (a.disciplina.data_previsao ?? "9999").localeCompare(b.disciplina.data_previsao ?? "9999") ||
    a.disciplina.disciplina.localeCompare(b.disciplina.disciplina, "pt-BR")
  );
}

/** Disciplina com dois responsáveis aparece no grupo dos dois: é trabalho de ambos. */
export function agruparDisciplinas(
  linhas: LinhaDisciplina[],
  por: AgrupamentoDisciplina,
  hoje: Date = new Date()
): GrupoDisciplinas[] {
  const grupos = new Map<string, GrupoDisciplinas & { ordem: number }>();
  const incluir = (id: string, titulo: string, ordem: number, linha: LinhaDisciplina) => {
    const g = grupos.get(id) ?? { id, titulo, ordem, concluidas: 0, atrasadas: 0, linhas: [] };
    g.linhas.push(linha);
    grupos.set(id, g);
  };

  for (const linha of linhas) {
    if (por === "projeto") incluir(linha.projeto.id, linha.projeto.nome, 0, linha);
    else if (por === "disciplina") incluir(linha.disciplina.disciplina, linha.disciplina.disciplina, 0, linha);
    else if (por === "prazo") {
      const f = faixaDePrazo(linha.disciplina, hoje);
      incluir(f.titulo, f.titulo, f.ordem, linha);
    } else {
      const nomes = [...new Set(getResponsaveisList(linha.disciplina).map((r) => r.responsavel_nome?.trim()))].filter(
        (n): n is string => !!n
      );
      if (nomes.length === 0) incluir(SEM_RESPONSAVEL, SEM_RESPONSAVEL, 1, linha);
      for (const n of nomes) incluir(n, n, 0, linha);
    }
  }

  return [...grupos.values()]
    .sort((a, b) => a.ordem - b.ordem || a.titulo.localeCompare(b.titulo, "pt-BR"))
    .map(({ ordem: _ordem, ...g }) => ({
      ...g,
      linhas: [...g.linhas].sort(porPrazo),
      concluidas: g.linhas.filter((l) => estaConcluida(l.disciplina)).length,
      // O grupo "Atrasadas" já diz isso no título.
      atrasadas: g.titulo === "Atrasadas" ? 0 : g.linhas.filter((l) => estaAtrasada(l.disciplina)).length,
    }));
}
