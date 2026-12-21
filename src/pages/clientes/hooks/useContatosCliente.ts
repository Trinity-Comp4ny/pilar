import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Json } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import type { ContatoCliente } from "@/hooks/useClientes";
import { monitoring } from "@/lib/monitoring";

/** Grava a lista inteira de contatos do cliente (jsonb) e atualiza a página. */
export function useSalvarContatos(clienteId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (contatos: ContatoCliente[]) => {
      const { error } = await supabase
        .from("clientes")
        .update({ contatos: contatos as unknown as Json })
        .eq("id", clienteId);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["cliente", clienteId] });
    },
    onError: (error) => {
      monitoring.captureException(error, { context: "salvarContatosCliente" });
      toast.error("Não foi possível salvar o contato", { description: "Tente novamente em instantes." });
    },
  });
}
