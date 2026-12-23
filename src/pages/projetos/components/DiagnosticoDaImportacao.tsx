import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatCurrency } from "@/lib/format";
import type { DiagnosticoDaImportacao as Diagnostico } from "../lib/diagnosticoDaImportacao";

const MOSTRAR = 5;
const nDias = (n: number) => `${n} ${n === 1 ? "dia" : "dias"}`;

function Numero({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe: string }) {
  return (
    <div className="space-y-1 px-4 py-3">
      <dt className="text-xs text-ink-soft">{rotulo}</dt>
      <dd>
        <span className="block text-xl font-medium tabular-nums text-ink">{valor}</span>
        <span className="block text-xs text-ink-soft">{detalhe}</span>
      </dd>
    </div>
  );
}

interface Props {
  diagnostico: Diagnostico;
  veValor: boolean;
  onFechar: () => void;
}

/** O escritório pelos números da própria planilha, logo depois de trazer os projetos (SPEC 211). */
export function DiagnosticoDaImportacao({ diagnostico: d, veValor, onFechar }: Props) {
  const restam = d.atrasados.length - MOSTRAR;
  return (
    <Dialog open onOpenChange={(v) => !v && onFechar()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Seu escritório em números</DialogTitle>
          <DialogDescription>Feito só com a planilha que você enviou.</DialogDescription>
        </DialogHeader>
        <dl className="grid divide-y divide-border rounded-lg border border-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <Numero
            rotulo="Em andamento"
            valor={String(d.emAndamento)}
            detalhe={
              veValor && d.valorEmAndamento !== null ? `${formatCurrency(d.valorEmAndamento)} em contratos` : "projetos"
            }
          />
          <Numero
            rotulo="Com prazo vencido"
            valor={String(d.atrasados.length)}
            detalhe={d.semPrazo > 0 ? `${d.semPrazo} sem prazo na planilha` : "entre os que não terminaram"}
          />
          <Numero
            rotulo="Entregues com atraso"
            valor={d.entregues > 0 ? `${d.entreguesDepois} de ${d.entregues}` : "–"}
            detalhe={
              d.entregues === 0
                ? "sem prazo e conclusão na planilha"
                : d.atrasoMedio !== null
                  ? `${nDias(d.atrasoMedio)} de atraso em média`
                  : "todos no prazo"
            }
          />
        </dl>
        {d.atrasados.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-sm font-medium text-ink">Comece por estes</h3>
            <ul className="divide-y divide-border rounded-lg border border-border text-sm">
              {d.atrasados.slice(0, MOSTRAR).map((p) => (
                <li key={p.id} className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                  <span className="min-w-0 truncate text-ink">{p.nome}</span>
                  <span className="shrink-0 tabular-nums text-ink-soft">venceu há {nDias(p.dias)}</span>
                </li>
              ))}
            </ul>
            {restam > 0 && (
              <p className="text-xs text-ink-soft">
                {restam === 1 ? "E mais 1 com prazo vencido." : `E mais ${restam} com prazo vencido.`}
              </p>
            )}
          </section>
        )}
        <DialogFooter>
          <Button variant="brand" onClick={onFechar}>
            Ver projetos
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
