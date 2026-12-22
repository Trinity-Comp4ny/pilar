import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Acao, Apontamento, Prioridade } from "@/pages/projetos/lib/apontamentos";

const CHAVE = "projeto-apontamentos";

export function useApontamentos(projetoId: string) {
  return useQuery({
    queryKey: [CHAVE, projetoId, "lista"],
    queryFn: async (): Promise<Apontamento[]> => {
      const { data, error } = await supabase
        .from("apontamentos")
        .select(
          "id, numero, titulo, descricao, categoria, prioridade, situacao, local, evidencia, responsavel_id, prazo, documento_versao_id, apontamento_disciplinas(disciplina_id, respondida_em)"
        )
        .eq("projeto_id", projetoId)
        .order("numero", { ascending: false });
      if (error) throw error;
      return data as Apontamento[];
    },
  });
}

export interface EventoApontamento {
  id: string;
  acao: string;
  detalhe: string | null;
  comentario: string | null;
  autor_nome: string | null;
  criado_em: string;
}

export function useApontamentoEventos(projetoId: string, id: string) {
  return useQuery({
    queryKey: [CHAVE, projetoId, "eventos", id],
    queryFn: async (): Promise<EventoApontamento[]> => {
      const { data, error } = await supabase
        .from("apontamento_eventos")
        .select("id, acao, detalhe, comentario, autor_nome, criado_em")
        .eq("apontamento_id", id)
        .order("criado_em", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

export interface DadosApontamento {
  titulo: string;
  descricao: string;
  categoria: string;
  prioridade: Prioridade;
  local: string;
  evidencia: string;
  responsavel_id: string;
  prazo: string;
  documento_versao_id: string;
  disciplinas: string[];
}

export function useApontamentoMutations(projetoId: string) {
  const qc = useQueryClient();
  const onSuccess = () => qc.invalidateQueries({ queryKey: [CHAVE, projetoId] });
  const salvar = useMutation({
    mutationFn: async ({ id, dados }: { id?: string; dados: DadosApontamento }) => {
      const { data, error } = await supabase.rpc("apontamento_salvar", {
        p_projeto: projetoId,
        p_dados: { ...dados },
        ...(id ? { p_id: id } : {}),
      });
      if (error) throw error;
      return data;
    },
    onSuccess,
  });
  const mover = useMutation({
    mutationFn: async (a: { id: string; acao: Acao; comentario?: string; disciplina?: string }) => {
      const { error } = await supabase.rpc("apontamento_mover", {
        p_id: a.id,
        p_acao: a.acao,
        ...(a.comentario ? { p_comentario: a.comentario } : {}),
        ...(a.disciplina ? { p_disciplina: a.disciplina } : {}),
      });
      if (error) throw error;
    },
    onSuccess,
  });
  const cobrar = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("apontamentos_cobrar", { p_projeto: projetoId });
      if (error) throw error;
      return data;
    },
    onSuccess,
  });
  return { salvar, mover, cobrar };
}
