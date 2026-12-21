import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface ResumoCliente {
  projetos: number;
  obras: number;
  /** Receita ainda não recebida dos projetos do cliente, em reais. */
  emAberto: number;
  /** O contato mais recente entre portal, proposta e recebimento. */
  ultimaInteracao: { em: string; texto: string } | null;
}

const VAZIO: ResumoCliente = { projetos: 0, obras: 0, emAberto: 0, ultimaInteracao: null };

const TEXTO_PROPOSTA: Record<string, string> = {
  aceita: "proposta aceita",
  aprovada: "proposta aprovada",
  enviada: "proposta enviada",
  recusada: "proposta recusada",
};

export function resumoOuVazio(mapa: Map<string, ResumoCliente> | undefined, id: string): ResumoCliente {
  return mapa?.get(id) ?? VAZIO;
}

/**
 * Relação de cada cliente da página com a empresa: quantos projetos e obras tem e
 * quanto falta receber. Busca só os clientes visíveis (a lista já é paginada).
 */
export function useResumoClientes(clienteIds: string[]) {
  const chave = [...clienteIds].sort().join(",");
  return useQuery({
    queryKey: ["clientes", "resumo", chave],
    enabled: clienteIds.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const [projetos, obras, portal, propostas] = await Promise.all([
        supabase.from("projetos_safe").select("id, cliente_id").in("cliente_id", clienteIds).is("deleted_at", null),
        supabase.from("obras").select("id, cliente_id").in("cliente_id", clienteIds).is("deleted_at", null),
        supabase.from("cliente_portal_accounts").select("cliente_id, ultimo_acesso").in("cliente_id", clienteIds),
        supabase
          .from("propostas")
          .select("cliente_id, status, updated_at, created_at")
          .in("cliente_id", clienteIds)
          .is("deleted_at", null),
      ]);
      if (projetos.error) throw projetos.error;
      if (obras.error) throw obras.error;
      if (portal.error) throw portal.error;
      if (propostas.error) throw propostas.error;

      const clienteDoProjeto = new Map<string, string>();
      const mapa = new Map<string, ResumoCliente>();
      const de = (id: string) => {
        let r = mapa.get(id);
        if (!r) {
          r = { ...VAZIO };
          mapa.set(id, r);
        }
        return r;
      };

      for (const p of projetos.data ?? []) {
        if (!p.id || !p.cliente_id) continue;
        clienteDoProjeto.set(p.id, p.cliente_id);
        de(p.cliente_id).projetos += 1;
      }
      for (const o of obras.data ?? []) {
        if (o.cliente_id) de(o.cliente_id).obras += 1;
      }

      const registrar = (clienteId: string | null, em: string | null, texto: string) => {
        if (!clienteId || !em) return;
        const r = de(clienteId);
        if (!r.ultimaInteracao || em > r.ultimaInteracao.em) r.ultimaInteracao = { em, texto };
      };
      for (const a of portal.data ?? []) registrar(a.cliente_id, a.ultimo_acesso, "viu o portal");
      for (const pr of propostas.data ?? []) {
        const texto = TEXTO_PROPOSTA[(pr.status ?? "").toLowerCase()] ?? "proposta atualizada";
        registrar(pr.cliente_id, pr.updated_at ?? pr.created_at, texto);
      }

      const projetoIds = [...clienteDoProjeto.keys()];
      if (projetoIds.length > 0) {
        const { data, error } = await supabase
          .from("lancamentos")
          .select("projeto_id, valor, status, data_efetivacao")
          .eq("tipo", "receita")
          .in("projeto_id", projetoIds);
        if (error) throw error;
        for (const l of data ?? []) {
          const cliente = l.projeto_id ? clienteDoProjeto.get(l.projeto_id) : undefined;
          if (!cliente) continue;
          if (l.status === "Recebido" || l.status === "Pago")
            registrar(cliente, l.data_efetivacao, "pagamento recebido");
          else de(cliente).emAberto += Number(l.valor ?? 0);
        }
      }
      return mapa;
    },
  });
}
