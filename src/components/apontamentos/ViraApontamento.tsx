import { useState } from "react";
import { Link } from "react-router-dom";
import { MessageSquareWarning } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/usePermissions";
import { codigo } from "@/lib/apontamentos";
import { useApontamentosDeOrigem, type OrigemApontamento } from "./useApontamentosDeOrigem";
import { ViraApontamentoDialog } from "./ViraApontamentoDialog";

interface Props {
  projetoId: string;
  origem: OrigemApontamento;
  /** O que o cliente ou a equipe escreveu: entra como descrição, para revisar. */
  texto: string;
}

/** Leva um pedido do cliente ou um registro da obra para a coordenação do projeto (SPEC 192). */
export function ViraApontamento({ projetoId, origem, texto }: Props) {
  const { can } = usePermissions();
  const { data, isSuccess } = useApontamentosDeOrigem(projetoId, can("projetos", "view"));
  const [aberto, setAberto] = useState(false);
  if (!isSuccess) return null;

  const existente = data.find((a) =>
    "mensagem" in origem ? a.mensagem_id === origem.mensagem : a.registro_id === origem.registro
  );
  if (existente) {
    return (
      <Button asChild variant="ghost" size="sm" className="h-9 gap-1.5 px-2.5 text-[13px]">
        <Link to={`/projetos/${projetoId}#coordenacao`}>
          <MessageSquareWarning className="h-4 w-4" aria-hidden="true" />
          {codigo(existente.numero)}
        </Link>
      </Button>
    );
  }
  if (!can("projetos", "edit")) return null;

  return (
    <>
      <Button variant="ghost" size="sm" className="h-9 gap-1.5 px-2.5 text-[13px]" onClick={() => setAberto(true)}>
        <MessageSquareWarning className="h-4 w-4" aria-hidden="true" />
        Criar apontamento
      </Button>
      {aberto && (
        <ViraApontamentoDialog projetoId={projetoId} origem={origem} texto={texto} onFechar={() => setAberto(false)} />
      )}
    </>
  );
}
