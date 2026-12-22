import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface ClienteDaObra {
  id: string;
  nome: string;
  email: string | null;
  empresaId: string;
}

const CAMPOS = "id, nome, sobrenome, email, empresa_id";

/** Cliente da obra: o do cadastro dela ou, sem ele, o do projeto ligado. Null quando não há nenhum dos dois. */
export function useClienteDaObra(clienteId: string | null, projetoId: string | null) {
  return useQuery({
    queryKey: ["cliente-da-obra", clienteId, projetoId],
    enabled: !!clienteId || !!projetoId,
    queryFn: async (): Promise<ClienteDaObra | null> => {
      let id = clienteId;
      if (!id) {
        const { data, error } = await supabase.from("projetos").select("cliente_id").eq("id", projetoId!).maybeSingle();
        if (error) throw error;
        id = data?.cliente_id ?? null;
      }
      if (!id) return null;
      const { data: c, error } = await supabase.from("clientes").select(CAMPOS).eq("id", id).maybeSingle();
      if (error) throw error;
      if (!c) return null;
      return {
        id: c.id,
        nome: [c.nome, c.sobrenome].filter(Boolean).join(" "),
        email: c.email,
        empresaId: c.empresa_id,
      };
    },
  });
}
