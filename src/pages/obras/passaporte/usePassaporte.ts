import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert } from "@/integrations/supabase/types";
import { quemFezDasFrentes, type DadosPassaporte, type FotoPassaporte, type ItemPassaporte } from "./conteudo";
import { assinarFotos } from "./fotos";

const chave = (obraId: string) => ["obra_passaporte", obraId] as const;

export function usePassaporte(obraId: string) {
  return useQuery({
    queryKey: chave(obraId),
    enabled: !!obraId,
    queryFn: async (): Promise<DadosPassaporte> => {
      const [ambientes, itens, fotos] = await Promise.all([
        supabase.from("obra_passaporte_ambiente").select("*").eq("obra_id", obraId).order("ordem").order("created_at"),
        supabase.from("obra_passaporte_item").select("*").eq("obra_id", obraId).order("ordem").order("created_at"),
        supabase
          .from("obra_passaporte_foto")
          .select("*, registro:obra_registro(data_registro)")
          .eq("obra_id", obraId)
          .order("ordem")
          .order("created_at"),
      ]);
      const erro = ambientes.error ?? itens.error ?? fotos.error;
      if (erro) throw erro;
      return {
        ambientes: ambientes.data ?? [],
        itens: itens.data ?? [],
        fotos: (fotos.data ?? []) as FotoPassaporte[],
      };
    },
  });
}

/** Miniaturas: endereço temporário de cada foto. */
export function useFotosAssinadas(paths: string[]) {
  return useQuery({
    queryKey: ["obra_passaporte_urls", ...paths],
    enabled: paths.length > 0,
    staleTime: 30 * 60_000,
    placeholderData: (antes) => antes,
    queryFn: () => assinarFotos(paths),
  });
}

const ultimaOrdem = (lista: { ordem: number }[]) => Math.max(0, ...lista.map((l) => l.ordem));

export type CamposDoAmbiente = Pick<
  TablesInsert<"obra_passaporte_ambiente">,
  "nome" | "pavimento" | "area_m2" | "observacoes"
>;
export type CamposDoItem = Omit<TablesInsert<"obra_passaporte_item">, "id" | "obra_id" | "empresa_id" | "ordem">;
export type FotoEscolhida = { registro_id: string; path: string; legenda: string | null };

type Tabela = "obra_passaporte_ambiente" | "obra_passaporte_item" | "obra_passaporte_foto";

/** Tudo o que muda no passaporte de uma obra. Novo entra no fim da lista. */
export function useEditarPassaporte(obraId: string, dados: DadosPassaporte | undefined) {
  const qc = useQueryClient();
  const aoTerminar = { onSuccess: () => qc.invalidateQueries({ queryKey: chave(obraId) }) };

  const criarAmbientes = useMutation({
    mutationFn: async (novos: CamposDoAmbiente[]): Promise<string[]> => {
      const base = ultimaOrdem(dados?.ambientes ?? []);
      const { data, error } = await supabase
        .from("obra_passaporte_ambiente")
        .insert(novos.map((a, i) => ({ ...a, obra_id: obraId, ordem: base + i + 1 })))
        .select("id");
      if (error) throw error;
      return (data ?? []).map((a) => a.id);
    },
    ...aoTerminar,
  });

  const mudarAmbiente = useMutation({
    mutationFn: async ({ id, ...campos }: Partial<CamposDoAmbiente> & { id: string }) => {
      const { error } = await supabase.from("obra_passaporte_ambiente").update(campos).eq("id", id);
      if (error) throw error;
    },
    ...aoTerminar,
  });

  const salvarItem = useMutation({
    mutationFn: async ({ id, tipo, ambiente_id, ...campos }: CamposDoItem & { id?: string }) => {
      const { error } = id
        ? await supabase.from("obra_passaporte_item").update(campos).eq("id", id)
        : await supabase
            .from("obra_passaporte_item")
            .insert({ ...campos, tipo, ambiente_id, obra_id: obraId, ordem: ultimaOrdem(dados?.itens ?? []) + 1 });
      if (error) throw error;
    },
    ...aoTerminar,
  });

  /** Fornecedores das etapas da obra. Devolve quantos entraram. */
  const trazerQuemFez = useMutation({
    mutationFn: async (): Promise<number> => {
      const { data, error } = await supabase
        .from("obra_frente")
        .select("nome, fornecedor:fornecedores(nome, telefone)")
        .eq("obra_id", obraId)
        .not("fornecedor_id", "is", null)
        .order("ordem");
      if (error) throw error;
      const itens: ItemPassaporte[] = dados?.itens ?? [];
      const novos = quemFezDasFrentes(data ?? [], itens);
      if (!novos.length) return 0;
      const base = ultimaOrdem(itens);
      const { error: erro } = await supabase
        .from("obra_passaporte_item")
        .insert(novos.map((n, i) => ({ ...n, tipo: "equipe", obra_id: obraId, ordem: base + i + 1 })));
      if (erro) throw erro;
      return novos.length;
    },
    ...aoTerminar,
  });

  const adicionarFotos = useMutation({
    mutationFn: async ({ ambienteId, fotos }: { ambienteId: string; fotos: FotoEscolhida[] }) => {
      const base = ultimaOrdem(dados?.fotos ?? []);
      const { error } = await supabase
        .from("obra_passaporte_foto")
        .insert(fotos.map((f, i) => ({ ...f, obra_id: obraId, ambiente_id: ambienteId, ordem: base + i + 1 })));
      if (error) throw error;
    },
    ...aoTerminar,
  });

  const definirCapa = useMutation({
    mutationFn: async ({ registro_id, path }: FotoEscolhida) => {
      const atual = dados?.fotos.find((f) => !f.ambiente_id);
      const { error } = atual
        ? await supabase.from("obra_passaporte_foto").update({ registro_id, path }).eq("id", atual.id)
        : await supabase.from("obra_passaporte_foto").insert({ registro_id, path, obra_id: obraId });
      if (error) throw error;
    },
    ...aoTerminar,
  });

  const legendar = useMutation({
    mutationFn: async ({ id, legenda }: { id: string; legenda: string | null }) => {
      const { error } = await supabase.from("obra_passaporte_foto").update({ legenda }).eq("id", id);
      if (error) throw error;
    },
    ...aoTerminar,
  });

  const excluir = useMutation({
    mutationFn: async ({ tabela, id }: { tabela: Tabela; id: string }) => {
      const { error } = await supabase.from(tabela).delete().eq("id", id);
      if (error) throw error;
    },
    ...aoTerminar,
  });

  return {
    criarAmbientes,
    mudarAmbiente,
    salvarItem,
    trazerQuemFez,
    adicionarFotos,
    definirCapa,
    legendar,
    excluir,
  };
}

export type EdicaoDoPassaporte = ReturnType<typeof useEditarPassaporte>;
