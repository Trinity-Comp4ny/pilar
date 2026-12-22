import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/usePermissions";

/** Cadastro de apoio que nasce só com o nome, de dentro do campo que precisa dele (SPEC 197). */
export type CadastroRapido =
  "categoria_receita" | "categoria_despesa" | "centro_custo" | "fornecedor" | "cliente" | "disciplina";

const ALVO: Record<CadastroRapido, { tabela: string; extra?: Record<string, string>; chaves: string[] }> = {
  categoria_receita: {
    tabela: "categorias_financeiras",
    extra: { tipo: "Receita" },
    chaves: ["finance-aux-data", "cadastros-financeiros"],
  },
  categoria_despesa: {
    tabela: "categorias_financeiras",
    extra: { tipo: "Despesa" },
    chaves: ["finance-aux-data", "cadastros-financeiros"],
  },
  centro_custo: { tabela: "centros_custo", chaves: ["finance-aux-data", "cadastros-financeiros"] },
  fornecedor: { tabela: "fornecedores", chaves: ["finance-aux-data", "fornecedores-lite", "fornecedores"] },
  cliente: { tabela: "clientes", chaves: ["finance-aux-data", "clientes"] },
  disciplina: { tabela: "disciplinas", chaves: ["disciplinas"] },
};

const MODULO: Partial<Record<CadastroRapido, "clientes" | "projetos">> = {
  cliente: "clientes",
  disciplina: "projetos",
};

/**
 * Devolve a função que cria o cadastro e responde o id, ou `undefined` quando a pessoa não
 * pode criar: aí o campo só busca, sem oferecer "Adicionar".
 */
export function useCadastroRapido(tipo: CadastroRapido): ((nome: string) => Promise<string>) | undefined {
  const queryClient = useQueryClient();
  const { can } = usePermissions();

  const criar = useCallback(
    async (nome: string) => {
      const { tabela, extra, chaves } = ALVO[tipo];
      const { data: empresaId } = await supabase.rpc("get_user_empresa_id");
      if (!empresaId) throw new Error("Usuário não associado a uma empresa");
      const { data, error } = await supabase
        .from(tabela as never)
        .insert({ nome, empresa_id: empresaId, ...extra } as never)
        .select("id")
        .single();
      if (error) throw error;
      chaves.forEach((chave) => void queryClient.invalidateQueries({ queryKey: [chave] }));
      return (data as { id: string }).id;
    },
    [queryClient, tipo]
  );

  return can(MODULO[tipo] ?? "financeiro", "edit") ? criar : undefined;
}
