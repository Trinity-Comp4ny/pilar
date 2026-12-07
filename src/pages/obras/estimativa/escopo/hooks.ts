// Dados da estimativa por escopo (SPEC 176): busca no SINAPI, recotação e gravação.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { calcularEscopo } from "@/pages/obras/estimativa/escopo/motor";
import { lerFichaDeEscopo, type FichaEscopo, type LinhaSalva } from "@/schemas/estimativaEscopo";
import type { Regime, Uf } from "@/schemas/estimativaObra";

export interface ServicoSinapi {
  codigo: number;
  descricao: string;
  unidade: string;
  mesBase: string;
  valor: number | null;
}

export const TERMO_MINIMO = 3;

export function useBuscaSinapi(termo: string, uf: Uf, regime: Regime) {
  const limpo = termo.trim();
  return useQuery({
    queryKey: ["sinapi-busca", limpo, uf, regime],
    enabled: limpo.length >= TERMO_MINIMO,
    queryFn: async (): Promise<ServicoSinapi[]> => {
      const { data, error } = await supabase.rpc("buscar_composicoes_sinapi", {
        p_termo: limpo,
        p_uf: uf,
        p_regime: regime,
      });
      if (error) throw error;
      return (data ?? []).map((s) => ({
        codigo: s.codigo,
        descricao: s.descricao,
        unidade: s.unidade,
        mesBase: s.mes_base,
        valor: s.valor,
      }));
    },
    staleTime: 5 * 60_000,
  });
}

/** Preço de novo para as linhas com código, quando o regime muda. Código sem custo na UF fica sem preço. */
export async function recotar(linhas: LinhaSalva[], uf: Uf, regime: Regime): Promise<LinhaSalva[]> {
  const codigos = [...new Set(linhas.flatMap((l) => (l.codigo ? [l.codigo] : [])))];
  if (codigos.length === 0) return linhas;
  const { data, error } = await supabase
    .from("sinapi_composicoes")
    .select("codigo, mes_base, custos")
    .eq("regime", regime)
    .in("codigo", codigos);
  if (error) throw error;
  const porCodigo = new Map((data ?? []).map((c) => [c.codigo, c]));
  return linhas.map((l) => {
    if (!l.codigo) return l;
    const achada = porCodigo.get(l.codigo);
    const valor = (achada?.custos as Partial<Record<Uf, number>> | undefined)?.[uf];
    return { ...l, precoSinapi: valor ?? null, mesBase: achada?.mes_base };
  });
}

export interface EstimativaDeEscopo {
  id: string;
  nome: string;
  clienteNome: string | null;
  /** Nulo quando o que está salvo não é uma estimativa por escopo legível. */
  ficha: FichaEscopo | null;
}

const CHAVE = ["estimativas-obra"] as const;

export function useEstimativaDeEscopo(id: string | undefined) {
  return useQuery({
    queryKey: [...CHAVE, id, "escopo"],
    enabled: !!id,
    queryFn: async (): Promise<EstimativaDeEscopo | null> => {
      const { data, error } = await supabase
        .from("estimativas_obra")
        .select("id, nome, cliente_nome, ficha")
        .eq("id", id!)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return { id: data.id, nome: data.nome, clienteNome: data.cliente_nome, ficha: lerFichaDeEscopo(data.ficha) };
    },
  });
}

export interface GravacaoDeEscopo {
  id?: string;
  nome: string;
  clienteNome: string | null;
  ficha: FichaEscopo;
  vinculo?: { leadId: string | null; propostaId: string | null; clienteId: string | null };
}

/** Foto imutável do que foi para o cliente (SPEC 176, requisito 20). O número da versão quem dá é o banco. */
export async function salvarVersaoDeEscopo(estimativaId: string, ficha: FichaEscopo): Promise<void> {
  const { data: empresa } = await supabase.rpc("get_user_empresa_id");
  if (!empresa) throw new Error("Usuário não vinculado a uma empresa");
  const r = calcularEscopo(ficha.linhas, ficha.bdiPct);
  const { error } = await supabase.from("estimativa_obra_versoes").insert({
    empresa_id: empresa,
    estimativa_id: estimativaId,
    ficha: ficha as unknown as Json,
    premissas: {},
    resultado: { modo: "escopo", total: r.total, custoDireto: r.custoDireto } as Json,
    // O estimador paramétrico não entra nesta conta.
    parametros_validados: false,
  });
  if (error) throw error;
}

export function useGravarEscopo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, nome, clienteNome, ficha, vinculo }: GravacaoDeEscopo): Promise<string> => {
      const r = calcularEscopo(ficha.linhas, ficha.bdiPct);
      const campos = {
        nome,
        cliente_nome: clienteNome,
        ficha: ficha as unknown as Json,
        resultado: { modo: "escopo", total: r.total, custoDireto: r.custoDireto } as Json,
      };
      if (id) {
        const { data, error } = await supabase.from("estimativas_obra").update(campos).eq("id", id).select("id");
        if (error) throw error;
        // A RLS não dá erro quando recusa: devolve zero linhas.
        if (!data?.length) throw new Error("Não foi possível salvar a estimativa");
        return id;
      }
      const { data: empresa } = await supabase.rpc("get_user_empresa_id");
      if (!empresa) throw new Error("Usuário não vinculado a uma empresa");
      const { data, error } = await supabase
        .from("estimativas_obra")
        .insert({
          ...campos,
          empresa_id: empresa,
          lead_id: vinculo?.leadId ?? null,
          proposta_id: vinculo?.propostaId ?? null,
          cliente_id: vinculo?.clienteId ?? null,
        })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE }),
  });
}
