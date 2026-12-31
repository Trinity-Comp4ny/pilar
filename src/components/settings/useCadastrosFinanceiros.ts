import { avisarExclusao } from "@/lib/avisarExclusao";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getSafeErrorMessage } from "@/lib/safeError";
import { softDelete } from "@/lib/softDelete";

export type TabelaCadastro = "categorias_financeiras" | "centros_custo";

export interface CadastroFinanceiro {
  id: string;
  nome: string;
  /** Lançamentos não excluídos que usam este cadastro. */
  usos: number;
  /** Só categoria. */
  tipo?: "Receita" | "Despesa";
  /** Só centro de custo. */
  codigo?: string | null;
  ativo: boolean;
}

const CHAVE = "cadastros-financeiros";

async function buscar(tabela: TabelaCadastro): Promise<CadastroFinanceiro[]> {
  const lista =
    tabela === "categorias_financeiras"
      ? supabase.from("categorias_financeiras").select("id, nome, tipo").is("deleted_at", null).order("nome")
      : supabase.from("centros_custo").select("id, nome, codigo, ativo").is("deleted_at", null).order("nome");
  const [cadastros, uso] = await Promise.all([lista, supabase.rpc("cadastros_financeiros_uso")]);
  if (cadastros.error) throw cadastros.error;
  if (uso.error) throw uso.error;
  const usos = new Map((uso.data ?? []).map((u) => [u.cadastro_id, u.usos]));
  return (cadastros.data as Partial<CadastroFinanceiro>[]).map((c) => ({
    ...c,
    id: c.id as string,
    nome: c.nome as string,
    ativo: c.ativo ?? true,
    usos: usos.get(c.id as string) ?? 0,
  }));
}

export function useCadastrosFinanceiros(tabela: TabelaCadastro) {
  return useQuery({ queryKey: [CHAVE, tabela], queryFn: () => buscar(tabela) });
}

type Mudanca =
  | { acao: "editar"; id: string; nome: string; codigo?: string | null }
  | { acao: "ativar"; id: string; ativo: boolean }
  | { acao: "excluir"; id: string }
  | { acao: "juntar"; id: string; para: string };

const FEITO: Record<Mudanca["acao"], string> = {
  editar: "Nome atualizado",
  ativar: "Centro de custo atualizado",
  excluir: "Excluído",
  juntar: "Lançamentos movidos",
};

/** Renomear, pausar, excluir e juntar: as quatro mudanças da página Cadastros. */
export function useMudarCadastro(tabela: TabelaCadastro) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (m: Mudanca) => {
      if (m.acao === "excluir") {
        const erro = await softDelete(tabela, m.id);
        if (erro) throw erro;
        return;
      }
      if (m.acao === "juntar") {
        const { error } = await supabase.rpc("juntar_cadastro_financeiro", {
          p_tabela: tabela,
          p_de: m.id,
          p_para: m.para,
        });
        if (error) throw error;
        return;
      }
      const campos =
        m.acao === "ativar"
          ? { ativo: m.ativo }
          : { nome: m.nome, ...(tabela === "centros_custo" && { codigo: m.codigo || null }) };
      const { error } = await supabase
        .from(tabela)
        .update(campos as never)
        .eq("id", m.id);
      if (error) throw error;
    },
    onSuccess: async (_r, m) => {
      const reler = async () => {
        await queryClient.invalidateQueries({ queryKey: [CHAVE] });
        await queryClient.invalidateQueries({ queryKey: ["finance-aux-data"] });
      };
      if (m.acao === "excluir") avisarExclusao(FEITO.excluir, tabela, m.id, reler);
      else toast.success(FEITO[m.acao]);
      // Juntar mexe em lançamentos: tudo que mostra categoria ou centro precisa reler.
      if (m.acao === "juntar") await queryClient.invalidateQueries();
      else await reler();
    },
    onError: (e) =>
      toast.error("Não foi possível salvar", { description: getSafeErrorMessage(e, "Tente de novo em instantes.") }),
  });
}
