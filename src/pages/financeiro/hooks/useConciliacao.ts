import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { extrairTextoPdf } from "@/lib/pdfText";
import { getSafeErrorMessage } from "@/lib/safeError";
import { classificar, type LinhaConciliacao, type Movimento, type TipoAlvo } from "../lib/conciliacao";
import { lerExtrato, type ExtratoLido } from "../lib/lerExtrato";
import type { ItemConciliado, LancamentoDaMovimentacao } from "@/lib/pagamento";
import { useImportFinanceiro, type AuxData } from "./useImportFinanceiro";

export type ResultadoImportacao = { arquivo: string; novas: number; repetidas: number; jaImportadoEm: string | null };
type Par = { movimento: string; tipo: TipoAlvo; alvo: string };

const SEM_AUX: AuxData = { categorias: [], contas: [], projetos: [], pendentes: [] };

/** Movimentações do extrato da conta, já com o par procurado (SPEC 178). */
export function useFilaConciliacao(contaId: string | null) {
  const { user, profile } = useAuth();
  return useQuery({
    queryKey: ["extrato_fila", profile?.empresa_id, user?.id, contaId],
    enabled: !!user?.id && !!profile?.empresa_id && !!contaId,
    queryFn: async (): Promise<LinhaConciliacao[]> => {
      const { data, error } = await supabase.rpc("extrato_fila", { p_conta: contaId as string });
      if (error) throw error;
      return classificar((data ?? []) as unknown as Movimento[]);
    },
  });
}

/** Lançamentos que podem compor a movimentação, do mais parecido para o menos (SPEC 204). */
export function useBuscarLancamentos(movimento: string, busca: string) {
  return useQuery({
    queryKey: ["extrato_buscar_lancamentos", movimento, busca],
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<LancamentoDaMovimentacao[]> => {
      const { data, error } = await supabase.rpc("extrato_buscar_lancamentos", {
        p_movimento: movimento,
        p_busca: busca,
      });
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Tudo que uma baixa muda nas outras telas do financeiro. */
const AFETADAS = [
  "extrato_buscar_lancamentos",
  "pagamentos-do-titulo",
  "pagamentos-projeto",
  "pagamentos-informados",
  "extrato_fila",
  "lancamentos-pagina",
  "lancamentos-resumo",
  "grupos-parcela-resumo",
  "titulos-posicao",
  "finance-data",
  "lancamentos-recentes",
  "caixa-previsto",
  "financeiro-pede-acao",
  "contas-cartoes",
];

function useGravar<V>(gravar: (v: V) => PromiseLike<{ error: unknown }>, falha: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: V) => {
      const { error } = await gravar(v);
      if (error) throw error;
    },
    onError: (e) => {
      toast.error(falha, { description: getSafeErrorMessage(e, "Tente de novo em instantes.") });
    },
    onSettled: () => Promise.all(AFETADAS.map((k) => qc.invalidateQueries({ queryKey: [k] }))),
  });
}

export const useConciliar = () =>
  useGravar((pares: Par[]) => supabase.rpc("extrato_conciliar", { p_pares: pares }), "Não foi possível conciliar");

export const useConciliarVarios = () =>
  useGravar(
    (v: { movimento: string; itens: ItemConciliado[] }) =>
      supabase.rpc("extrato_conciliar_varios", { p_movimento: v.movimento, p_itens: v.itens }),
    "Não foi possível conciliar"
  );

export const useLancarMovimento = () =>
  useGravar(
    (v: { movimento: string; descricao: string; categoriaId: string | null; projetoId: string | null }) =>
      supabase.rpc("extrato_lancar", {
        p_movimento: v.movimento,
        p_descricao: v.descricao,
        ...(v.categoriaId ? { p_categoria: v.categoriaId } : {}),
        ...(v.projetoId ? { p_projeto: v.projetoId } : {}),
      }),
    "Não foi possível lançar"
  );

export const useIgnorarMovimento = () =>
  useGravar(
    (v: { movimento: string; motivo: string }) =>
      supabase.rpc("extrato_ignorar", { p_movimento: v.movimento, p_motivo: v.motivo }),
    "Não foi possível ignorar"
  );

export const useDesfazerConciliacao = () =>
  useGravar(
    (movimento: string) => supabase.rpc("extrato_desfazer", { p_movimento: movimento }),
    "Não foi possível desfazer"
  );

/** Lê o arquivo e guarda as movimentações na conta. Não cria nem altera lançamento. */
export function useImportarExtrato(contaId: string | null) {
  const qc = useQueryClient();
  const { extrairTextoIA } = useImportFinanceiro();

  const lerPdf = async (file: File): Promise<Omit<ExtratoLido, "hash">> => {
    const texto = await extrairTextoPdf(file);
    if (!texto.trim()) throw new Error("Este PDF é uma imagem. Baixe o extrato em OFX ou CSV no site do banco.");
    const { itens, avisos } = await extrairTextoIA(texto, "extrato", SEM_AUX);
    return {
      avisos,
      linhas: itens.map((i) => ({
        data: i.data,
        descricao: i.descricao,
        valorComSinal: i.tipo === "despesa" ? -i.valor : i.valor,
      })),
    };
  };

  return useMutation({
    mutationFn: async (file: File): Promise<ResultadoImportacao> => {
      const { linhas, hash } = await lerExtrato(file, lerPdf);
      const { data, error } = await supabase.rpc("extrato_importar", {
        p_conta: contaId as string,
        p_arquivo: file.name,
        p_hash: hash,
        p_linhas: linhas.map((l) => ({ data: l.data, descricao: l.descricao, valor: l.valorComSinal })),
      });
      if (error) throw error;
      const r = data[0];
      return { arquivo: file.name, novas: r.novas, repetidas: r.repetidas, jaImportadoEm: r.ja_importado_em };
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["extrato_fila"] }),
    onError: (e) => {
      // Mensagem da leitura do arquivo é nossa e diz o que fazer; a do banco passa pelo filtro.
      const nossa = e instanceof Error && !("code" in e) ? e.message : null;
      toast.error("Não foi possível ler o extrato", {
        description: nossa ?? getSafeErrorMessage(e, "Confira o arquivo e tente de novo."),
      });
    },
  });
}
