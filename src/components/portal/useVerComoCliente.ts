import { useCallback, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/usePermissions";
import { getSafeErrorMessage } from "@/lib/safeError";
import { iniciarPrevia } from "@/hooks/useClienteAuth";

/**
 * Abre o portal como o cliente vê, em somente leitura (SPEC 200). O portal mostra parcelas e a conta
 * da obra: quem não vê o financeiro no app também não abre a prévia (o banco confere de novo).
 */
export function useVerComoCliente() {
  const { isAdmin, role, can } = usePermissions();
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();
  const [abrindo, setAbrindo] = useState(false);
  const pode = (isAdmin || role === "coordenador") && can("financeiro");

  const abrir = useCallback(
    async (clienteId: string, destino = "/cliente/dashboard") => {
      setAbrindo(true);
      try {
        const { data, error } = await supabase.rpc("portal_iniciar_previa", { p_cliente_id: clienteId });
        if (error) throw error;
        iniciarPrevia(data, `${pathname}${search}${hash}`);
        navigate(destino);
      } catch (e) {
        toast.error("Não foi possível abrir o portal", { description: getSafeErrorMessage(e, "Tente novamente.") });
      } finally {
        setAbrindo(false);
      }
    },
    [navigate, pathname, search, hash]
  );

  return { pode, abrir, abrindo };
}
