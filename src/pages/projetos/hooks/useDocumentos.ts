import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { AcaoVersao, Documento } from "@/pages/projetos/lib/documentos";

const CHAVE = "projeto-documentos";

export function useDocumentos(projetoId: string) {
  return useQuery({
    queryKey: [CHAVE, projetoId],
    queryFn: async (): Promise<Documento[]> => {
      const { data, error } = await supabase
        .from("documentos")
        .select(
          "id, codigo, titulo, disciplina_id, para_cliente, documento_versoes(id, revisao, url, descricao, situacao, motivo, enviada_por_nome, criada_em, decidida_por_nome, decidida_em)"
        )
        .eq("projeto_id", projetoId)
        .order("codigo")
        .order("criada_em", { referencedTable: "documento_versoes", ascending: false });
      if (error) throw error;
      return data as Documento[];
    },
  });
}

export interface NovaVersao {
  documento: string;
  revisao: string;
  url: string;
  descricao: string;
}

export function useDocumentoMutations(projetoId: string) {
  const qc = useQueryClient();
  const onSuccess = () => qc.invalidateQueries({ queryKey: [CHAVE, projetoId] });
  const salvar = useMutation({
    mutationFn: async (d: { id?: string; codigo: string; titulo: string; disciplina: string }): Promise<string> => {
      const { data, error } = await supabase.rpc("documento_salvar", {
        p_projeto: projetoId,
        p_codigo: d.codigo,
        p_titulo: d.titulo,
        ...(d.disciplina ? { p_disciplina: d.disciplina } : {}),
        ...(d.id ? { p_id: d.id } : {}),
      });
      if (error) throw error;
      return data;
    },
    onSuccess,
  });
  const adicionarVersao = useMutation({
    mutationFn: async (v: NovaVersao) => {
      const { error } = await supabase.rpc("documento_versao_adicionar", {
        p_documento: v.documento,
        p_revisao: v.revisao,
        p_url: v.url,
        p_descricao: v.descricao,
      });
      if (error) throw error;
    },
    onSuccess,
  });
  const mover = useMutation({
    mutationFn: async (a: { id: string; acao: AcaoVersao; motivo?: string }) => {
      const { error } = await supabase.rpc("documento_versao_mover", {
        p_id: a.id,
        p_acao: a.acao,
        ...(a.motivo ? { p_motivo: a.motivo } : {}),
      });
      if (error) throw error;
    },
    onSuccess,
  });
  const mostrar = useMutation({
    mutationFn: async (a: { id: string; mostrar: boolean }) => {
      const { error } = await supabase.rpc("documento_mostrar_cliente", { p_id: a.id, p_mostrar: a.mostrar });
      if (error) throw error;
    },
    onSuccess,
  });
  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("documento_excluir", { p_id: id });
      if (error) throw error;
    },
    onSuccess,
  });
  return { salvar, adicionarVersao, mover, mostrar, excluir };
}
