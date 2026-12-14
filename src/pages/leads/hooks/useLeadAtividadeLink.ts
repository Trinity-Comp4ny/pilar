import { useEffect } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

/**
 * Links antigos (notificação de menção) chegam como `?lead=<id>`: levam à página do
 * lead. Devolve o comentário a destacar, se o link apontar para um.
 */
export function useLeadAtividadeLink(): string | null {
  const [params] = useSearchParams();
  const { id } = useParams();
  const navigate = useNavigate();
  const antigo = params.get("lead");
  const comentario = params.get("comentario");
  useEffect(() => {
    if (!antigo || id) return;
    const destino = comentario ? `?comentario=${encodeURIComponent(comentario)}` : "";
    navigate(`/gestao/leads/${antigo}${destino}`, { replace: true });
  }, [antigo, comentario, id, navigate]);
  return comentario;
}
