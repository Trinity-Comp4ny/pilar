import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { edgeFunctionErrorMessage } from "@/lib/edgeFunctionError";
import type { DadosApontamento } from "@/pages/projetos/hooks/useApontamentos";
import type { Prioridade } from "@/pages/projetos/lib/apontamentos";

const CHAVE = "projeto-atas";

export interface ItemDaAta {
  id: string;
  ordem: number;
  tipo: "pendencia" | "decisao" | "pergunta";
  titulo: string;
  trecho: string;
  categoria: string | null;
  prioridade: Prioridade | null;
  disciplinas: string[];
  responsavel_id: string | null;
  prazo: string | null;
  parecido_id: string | null;
  situacao: "pendente" | "criada" | "vinculada" | "rejeitada";
  apontamento_id: string | null;
}

export interface Ata {
  id: string;
  titulo: string;
  data: string;
  texto: string;
  analisada_em: string | null;
  projeto_ata_itens: ItemDaAta[];
}

export function useAtas(projetoId: string) {
  return useQuery({
    queryKey: [CHAVE, projetoId],
    queryFn: async (): Promise<Ata[]> => {
      const { data, error } = await supabase
        .from("projeto_atas")
        .select(
          "id, titulo, data, texto, analisada_em, projeto_ata_itens(id, ordem, tipo, titulo, trecho, categoria, prioridade, disciplinas, responsavel_id, prazo, parecido_id, situacao, apontamento_id)"
        )
        .eq("projeto_id", projetoId)
        .order("data", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data as Ata[];
    },
  });
}

export function useAtaMutations(projetoId: string) {
  const qc = useQueryClient();
  const recarregar = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: [CHAVE, projetoId] }),
      qc.invalidateQueries({ queryKey: ["projeto-apontamentos", projetoId] }),
    ]);
  const salvar = useMutation({
    mutationFn: async (a: { titulo: string; data: string; texto: string }): Promise<string> => {
      const { data, error } = await supabase.rpc("ata_salvar", {
        p_projeto: projetoId,
        p_titulo: a.titulo,
        p_data: a.data,
        p_texto: a.texto,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: recarregar,
  });
  /** Gasta créditos de IA. Falha não grava nada, e a mensagem já vem pronta para a tela. */
  const analisar = useMutation({
    mutationFn: async (ataId: string) => {
      const { error } = await supabase.functions.invoke("ata-analisar", { body: { ata_id: ataId } });
      if (error) throw new Error(await edgeFunctionErrorMessage(error, "Não consegui falar com a IA agora."));
    },
    onSuccess: recarregar,
  });
  const decidir = useMutation({
    mutationFn: async (d: {
      id: string;
      decisao: "criar" | "vincular" | "rejeitar";
      dados?: DadosApontamento;
      apontamento?: string;
    }) => {
      const { error } = await supabase.rpc("ata_item_decidir", {
        p_id: d.id,
        p_decisao: d.decisao,
        ...(d.dados ? { p_dados: { ...d.dados } } : {}),
        ...(d.apontamento ? { p_apontamento: d.apontamento } : {}),
      });
      if (error) throw error;
    },
    onSuccess: recarregar,
  });
  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("ata_excluir", { p_id: id });
      if (error) throw error;
    },
    onSuccess: recarregar,
  });
  return { salvar, analisar, decidir, excluir };
}
