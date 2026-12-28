import { formatDate, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Conferencia } from "@/pages/obras/lib/medicaoEmpreiteiro";

/** Cobrado x diário, lado a lado, com a diferença dita em uma frase. */
export function ConferenciaMedicao({
  conferencia,
  cobrada,
  unidade,
  medidoAte,
}: {
  conferencia: Conferencia | null;
  cobrada: number;
  unidade: string;
  medidoAte: string;
}) {
  const qtd = (n: number) => `${formatNumber(n, 3)} ${unidade}`;
  if (!conferencia) {
    return (
      <p className="rounded-lg border p-3 text-sm text-muted-foreground">
        O diário não tem medição deste serviço até {formatDate(medidoAte)}. Confira na obra antes de aprovar.
      </p>
    );
  }
  const { medido, jaAprovado, saldo, aMais } = conferencia;
  return (
    <div className="space-y-2 rounded-lg border p-3">
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Ele cobrou</dt>
          <dd className="font-medium tabular-nums text-ink">{qtd(cobrada)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">
            {jaAprovado > 0 ? "O diário mostra, fora o já pago" : "O diário mostra"}
          </dt>
          <dd className="font-medium tabular-nums text-ink">{qtd(saldo)}</dd>
        </div>
      </dl>
      {jaAprovado > 0 && (
        <p className="text-xs text-muted-foreground">
          {qtd(medido)} medidos até {formatDate(medidoAte)}, {qtd(jaAprovado)} já aprovados.
        </p>
      )}
      <p className={cn("text-sm", aMais > 0 ? "text-warning-strong" : "text-positive-strong")}>
        {aMais > 0 ? `Cobrou ${qtd(aMais)} a mais do que o diário mostra.` : "A cobrança cabe no que o diário mostra."}
      </p>
    </div>
  );
}
