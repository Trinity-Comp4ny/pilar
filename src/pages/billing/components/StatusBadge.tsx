import { PontoStatus } from "@/components/StatusBadge";
import type { StatusTone } from "@/lib/status";
import type { MySubscription } from "../hooks/useMySubscription";

const SITUACAO: Record<MySubscription["status"], { rotulo: string; tom: StatusTone }> = {
  active: { rotulo: "Ativa", tom: "positive" },
  trialing: { rotulo: "Em teste", tom: "info" },
  overdue: { rotulo: "Em atraso", tom: "warning" },
  canceled: { rotulo: "Cancelada", tom: "neutral" },
  expired: { rotulo: "Expirada", tom: "danger" },
};

export function StatusBadge({ status }: { status: MySubscription["status"] }) {
  return <PontoStatus tom={SITUACAO[status].tom}>{SITUACAO[status].rotulo}</PontoStatus>;
}
