import { PontoStatus } from "@/components/StatusBadge";
import { rotuloStatusDisciplina } from "@/lib/disciplinaStatus";
import type { StatusTone } from "@/lib/status";

const TOM: Record<string, StatusTone> = {
  Concluído: "positive",
  "Em Andamento": "info",
  "Não Iniciado": "neutral",
  Pendente: "warning",
};

export function DisciplinaStatusBadge({ status }: { status: string | undefined }) {
  return <PontoStatus tom={TOM[status || "Não Iniciado"] ?? "neutral"}>{rotuloStatusDisciplina(status)}</PontoStatus>;
}
