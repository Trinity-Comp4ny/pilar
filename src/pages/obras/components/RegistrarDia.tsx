import { useObraRdos } from "@/pages/obras/hooks/useObraRdo";
import { RdoFormDialog } from "./RdoFormDialog";

/** Registro do dia aberto pelo topo da obra, de qualquer aba. */
export function RegistrarDia({ obraId, onFechar }: { obraId: string; onFechar: () => void }) {
  // Só abre com os dias já lidos: o formulário usa a lista para não criar dois registros no mesmo dia.
  const { data: rdos = [], isPending } = useObraRdos(obraId);
  if (isPending) return null;
  return <RdoFormDialog open onOpenChange={(v) => !v && onFechar()} obraId={obraId} rdos={rdos} />;
}
