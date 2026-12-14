import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Envio } from "./emailsLib";

const PAGINA = 1000;
const TETO = 5000;

const COLUNAS =
  "id, empresa_id, classe, tipo, destinatario, assunto, status, erro, resend_id, referencia_tipo, referencia_id, created_at, updated_at";

/** Envios de todas as empresas no período. A RLS só entrega isso ao ultra admin. */
export function useEnviosDeEmail(dias: number) {
  return useQuery({
    queryKey: ["ultra", "emails", dias],
    queryFn: async () => {
      const desde = new Date(Date.now() - dias * 86_400_000).toISOString();
      const envios: Envio[] = [];
      while (envios.length < TETO) {
        const { data, error } = await supabase
          .from("email_envios")
          .select(COLUNAS)
          .gte("created_at", desde)
          .order("created_at", { ascending: false })
          .order("id")
          .range(envios.length, envios.length + PAGINA - 1);
        if (error) throw error;
        envios.push(...(data as Envio[]));
        if (data.length < PAGINA) break;
      }
      return { envios, cortado: envios.length >= TETO };
    },
  });
}

export function useSupressoesDeEmail() {
  return useQuery({
    queryKey: ["ultra", "emails", "supressoes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("email_supressoes")
        .select("email, motivo, detalhe, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}
