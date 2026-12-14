import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface ObraResumo {
  id: string;
  nome: string;
  status: string;
  created_at?: string | null;
}

/** Uma pessoa com acesso ao portal (para a linha do tempo do cliente). */
export interface AcessoPortalResumo {
  email: string | null;
  nome: string;
  criadoEm: string | null;
  ultimoAcesso: string | null;
}

export interface RecebivelResumo {
  id: string;
  descricao: string | null;
  valor: number;
  vencimento: string | null;
  recebidoEm: string | null;
  recebido: boolean;
  /** "3/4": qual parcela é; lançamento avulso é 1/1. */
  parcela: string;
  /** Link direto para o painel desta cobrança no Financeiro. */
  link: string;
}

/**
 * O que a página do cliente mostra além do cadastro: obras, o que falta receber e o que
 * já foi pago nos projetos dele, e o último acesso ao portal.
 */
export function useClienteRelacao(clienteId: string, projetoIds: string[]) {
  const chaveProjetos = [...projetoIds].sort().join(",");
  return useQuery({
    queryKey: ["cliente-relacao", clienteId, chaveProjetos],
    enabled: !!clienteId,
    staleTime: 60_000,
    queryFn: async () => {
      const [obras, portal, receitas] = await Promise.all([
        supabase
          .from("obras")
          .select("id, nome, status, created_at")
          .eq("cliente_id", clienteId)
          .is("deleted_at", null),
        supabase
          .from("cliente_portal_accounts")
          .select("email, nome, created_at, ultimo_acesso")
          .eq("cliente_id", clienteId),
        projetoIds.length > 0
          ? supabase
              .from("lancamentos")
              .select("id, descricao, valor, data_vencimento, data_efetivacao, status, parcela_numero, parcela_total")
              .eq("tipo", "receita")
              .in("projeto_id", projetoIds)
              .order("data_vencimento", { ascending: true })
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (obras.error) throw obras.error;
      if (receitas.error) throw receitas.error;

      const acessos = (portal.data ?? [])
        .map((a) => a.ultimo_acesso)
        .filter((d): d is string => !!d)
        .sort();

      const recebiveis: RecebivelResumo[] = (receitas.data ?? []).map((l) => ({
        id: l.id ?? "",
        descricao: l.descricao,
        valor: Number(l.valor ?? 0),
        vencimento: l.data_vencimento,
        recebidoEm: l.data_efetivacao,
        recebido: l.status === "Recebido" || l.status === "Pago",
        parcela: `${l.parcela_numero ?? 1}/${l.parcela_total ?? 1}`,
        link: `/gestao/financeiro?tab=lancamentos&lancamento=${l.id}`,
      }));

      const acessosPortal: AcessoPortalResumo[] = (portal.data ?? []).map((a) => ({
        email: a.email,
        nome: a.nome,
        criadoEm: a.created_at,
        ultimoAcesso: a.ultimo_acesso,
      }));

      return {
        acessosPortal,
        obras: (obras.data ?? []) as ObraResumo[],
        ultimoAcessoPortal: acessos.at(-1) ?? null,
        recebiveis,
      };
    },
  });
}
