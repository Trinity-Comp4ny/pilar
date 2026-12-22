import { statusDef, statusLabel, TONE_PONTO, type StatusDomain, type StatusTone } from "@/lib/status";
import { cn } from "@/lib/utils";

/**
 * Situação em ponto e texto: o ponto dá o sinal e o texto se lê. Numa lista com muitas
 * linhas, selo colorido em cada uma disputa atenção com o dado.
 */
export function PontoStatus({ tom, children, className }: { tom: StatusTone; children: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 whitespace-nowrap text-[13px] text-ink-soft", className)}>
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", TONE_PONTO[tom])} />
      {children}
    </span>
  );
}

/**
 * Status de domínio com cor resolvida pelo registry único (ADR 0008).
 * Uso: <StatusBadge domain="financeiro" status="Pago" />
 * Nunca passar cor por fora; se o status precisa de outro tom, muda no registry.
 */
interface StatusBadgeProps {
  domain: StatusDomain;
  status: string;
  className?: string;
}

export function StatusBadge({ domain, status, className }: StatusBadgeProps) {
  return (
    <PontoStatus tom={statusDef(domain, status).tone} className={className}>
      {statusLabel(domain, status)}
    </PontoStatus>
  );
}
