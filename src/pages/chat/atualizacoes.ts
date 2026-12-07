import type { QueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { disciplinaStatusOptions } from "@/types/projetos";
import { PRIORIDADE_LABEL, STATUS_LABEL } from "@/lib/tarefas/status";

export type Entidade = "disciplina" | "tarefa" | "projeto";

type Campo = { rotulo: string; opcoes?: { valor: string; rotulo: string }[] };

const opcoes = (m: Record<string, string>) => Object.entries(m).map(([valor, rotulo]) => ({ valor, rotulo }));

/** O que o agente pode alterar. Espelha CAMPOS de supabase/functions/ai-chat/atualizar.ts. */
export const ENTIDADES: Record<Entidade, { nome: string; tabela: string; campos: Record<string, Campo> }> = {
  disciplina: {
    nome: "Disciplina",
    tabela: "projeto_disciplinas",
    campos: {
      status: { rotulo: "Status", opcoes: disciplinaStatusOptions.map((s) => ({ valor: s, rotulo: s })) },
      data_fim: { rotulo: "Prazo" },
    },
  },
  tarefa: {
    nome: "Tarefa",
    tabela: "tarefas",
    campos: {
      status: { rotulo: "Status", opcoes: opcoes(STATUS_LABEL) },
      prazo: { rotulo: "Prazo" },
      prioridade: { rotulo: "Prioridade", opcoes: opcoes(PRIORIDADE_LABEL) },
    },
  },
  projeto: {
    nome: "Projeto",
    tabela: "projetos",
    campos: {
      prioridade: { rotulo: "Prioridade", opcoes: opcoes({ Alta: "Alta", Media: "Média", Baixa: "Baixa" }) },
      data_previsao: { rotulo: "Prazo" },
    },
  },
};

export type Registro = { id: string; nome: string; projeto: string; atual: Record<string, string | null> };

type Linha = Record<string, unknown> & { projetos?: { nome: string } | null };

export async function buscarRegistros(entidade: Entidade): Promise<Registro[]> {
  const consulta =
    entidade === "disciplina"
      ? supabase.from("projeto_disciplinas").select("id, nome, status, data_fim, projetos(nome)").order("nome")
      : entidade === "tarefa"
        ? supabase.from("tarefas").select("id, titulo, status, prazo, prioridade, projetos(nome)").order("titulo")
        : supabase.from("projetos").select("id, nome, prioridade, data_previsao").is("deleted_at", null).order("nome");
  const { data, error } = await consulta;
  if (error) throw error;
  return ((data ?? []) as unknown as Linha[]).map((l) => ({
    id: String(l.id),
    nome: String(l.nome ?? l.titulo),
    projeto: l.projetos?.nome ?? "",
    atual: l as unknown as Record<string, string | null>,
  }));
}

const normalizar = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/** Pré-seleção: só quando sobra exatamente um registro. Na dúvida fica vazio e a pessoa escolhe. */
export function sugerirAlvo(registros: Registro[], alvo: string, projeto: string): string {
  const procurado = normalizar(alvo);
  if (!procurado) return "";
  let achados = registros.filter((r) => normalizar(r.nome) === procurado);
  if (!achados.length) achados = registros.filter((r) => normalizar(r.nome).includes(procurado));
  if (achados.length > 1 && projeto)
    achados = achados.filter((r) => normalizar(r.projeto).includes(normalizar(projeto)));
  return achados.length === 1 ? achados[0].id : "";
}

/** Mesmo update das telas, sob RLS; linha nenhuma alterada = sem permissão. */
export async function aplicarAtualizacao(
  runId: string,
  payload: Record<string, unknown>,
  cache: QueryClient
): Promise<void> {
  const { entidade, id, campo, valor } = payload as { entidade: Entidade; id: string; campo: string; valor: string };
  const alvo = ENTIDADES[entidade];
  if (!alvo?.campos[campo]) throw new Error("Alteração não permitida");
  const patch: Record<string, unknown> = { [campo]: valor };
  if (entidade === "disciplina" && campo === "status") {
    patch.data_fim_real = valor === "Concluído" ? format(new Date(), "yyyy-MM-dd") : null;
  }
  const { data, error } = await supabase
    .from(alvo.tabela as "tarefas")
    .update(patch as never)
    .eq("id", id)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Sem permissão para alterar este registro");
  await supabase
    .from("agent_runs")
    .update({ status: "executed", result: { acao: "atualizar", entidade, id, campo, valor } })
    .eq("id", runId);
  await cache.invalidateQueries();
}
