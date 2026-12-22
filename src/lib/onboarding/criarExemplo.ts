import { supabase } from "@/integrations/supabase/client";
import { formatDateLocal } from "@/lib/businessDays";
import { NOME_DO_EXEMPLO, montarExemplo } from "@/lib/onboarding/exemplo";
import type { FluxoDisciplinaTemplate } from "@/types/fluxoDisciplinas";

/**
 * Preenche o "Projeto de exemplo" (SPEC 195). O cadastro self-serve já cria um vazio; quem veio por convite
 * ganha um só se ainda não tiver projeto nenhum. Devolve o id do exemplo, ou null se a empresa não terá um.
 */
export async function criarProjetoDeExemplo(
  disciplinas: FluxoDisciplinaTemplate[],
  empresaId: string
): Promise<string | null> {
  const exemplo = montarExemplo(disciplinas, formatDateLocal(new Date()));
  if (!exemplo) return null;
  const datas = { data_inicio: exemplo.data_inicio, data_previsao: exemplo.data_previsao };

  const { data: projetos, error } = await supabase
    .from("projetos")
    .select("id, nome, exemplo, projeto_disciplinas(id)")
    .eq("empresa_id", empresaId)
    .is("deleted_at", null)
    .order("exemplo", { ascending: false })
    .limit(1);
  if (error) throw error;

  const primeiro = projetos?.[0];
  let id: string;
  if (primeiro) {
    if (!primeiro.exemplo || primeiro.nome !== NOME_DO_EXEMPLO) return null;
    // Quem repete o fim do onboarding encontra o exemplo pronto.
    if (primeiro.projeto_disciplinas.length > 0) return primeiro.id;
    id = primeiro.id;
    const { error: erroDatas } = await supabase
      .from("projetos")
      .update({ ...datas, status: "Em andamento" })
      .eq("id", id);
    if (erroDatas) throw erroDatas;
  } else {
    const { data, error: erroProjeto } = await supabase
      .from("projetos")
      .insert({ ...datas, empresa_id: empresaId, nome: NOME_DO_EXEMPLO, exemplo: true, status: "Em andamento" })
      .select("id")
      .single();
    if (erroProjeto) throw erroProjeto;
    id = data.id;
  }

  // O id nasce aqui: as tarefas entram no mesmo lote sem depender da ordem de retorno do banco.
  const comId = exemplo.disciplinas.map((d) => ({ ...d, id: crypto.randomUUID() }));
  const { error: erroDisciplinas } = await supabase
    .from("projeto_disciplinas")
    .insert(comId.map(({ tarefas: _tarefas, ...d }) => ({ ...d, projeto_id: id })));
  if (erroDisciplinas) throw erroDisciplinas;

  const { error: erroTarefas } = await supabase
    .from("projeto_disciplina_checklist")
    .insert(comId.flatMap((d) => d.tarefas.map((t, ordem) => ({ ...t, ordem, projeto_disciplina_id: d.id }))));
  if (erroTarefas) throw erroTarefas;
  return id;
}
