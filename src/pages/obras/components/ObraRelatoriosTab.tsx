import { useState } from "react";
import { BookOpen, ClipboardList, FileText } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { CompartilharButton } from "@/components/mobile/CompartilharButton";
import { useObraRdos } from "@/pages/obras/hooks/useObraRdo";
import {
  periodoPadrao,
  periodoValido,
  rdosDoPeriodo,
  textoDoRelatorio,
  type PeriodoRelatorio,
} from "@/pages/obras/lib/relatorioDiario";
import { RelatorioClienteDialog } from "./RelatorioClienteDialog";
import { RelatorioSemanal } from "./RelatorioSemanal";
import { RelatorioDiarioDialog } from "./RelatorioDiarioDialog";

/**
 * Aba "Relatórios" da obra: tudo o que sai para o cliente num lugar só. Prestação de contas
 * (financeiro) e diário por período, cada um em PDF pelo navegador ou pela folha de compartilhar.
 */
export function ObraRelatoriosTab({
  obraId,
  obraNome,
  mostrarFinanceiro,
  mostrarDiario,
  mostrarSemanal = false,
  noPortal = false,
}: {
  obraId: string;
  obraNome: string;
  mostrarFinanceiro: boolean;
  mostrarDiario: boolean;
  /** Escreve ao cliente: rascunho da semana e o que já foi enviado. */
  mostrarSemanal?: boolean;
  noPortal?: boolean;
}) {
  const { data: rdos = [] } = useObraRdos(mostrarDiario ? obraId : undefined);
  const [periodo, setPeriodo] = useState<PeriodoRelatorio>(() => periodoPadrao());
  const [financeiroAberto, setFinanceiroAberto] = useState(false);
  const [diarioAberto, setDiarioAberto] = useState(false);

  const doPeriodo = rdosDoPeriodo(rdos, periodo);
  const valido = periodoValido(periodo);

  return (
    <div className="space-y-4">
      {mostrarSemanal && <RelatorioSemanal obraId={obraId} noPortal={noPortal} />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {mostrarFinanceiro && (
          <section className="space-y-3 rounded-xl border border-border bg-white p-4">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-ink">Prestação de contas</h3>
            </div>
            <p className="text-sm text-muted-foreground">
              Aportes, gastos, saldo e orçado x realizado. É o que o dono da obra vê no portal.
            </p>
            <Button variant="brand" size="sm" onClick={() => setFinanceiroAberto(true)}>
              Abrir relatório
            </Button>
          </section>
        )}

        {mostrarDiario && (
          <section className="space-y-3 rounded-xl border border-border bg-white p-4">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-ink">Diário por período</h3>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="rel-de">De</Label>
                <DatePicker id="rel-de" value={periodo.de} onChange={(v) => setPeriodo({ ...periodo, de: v })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rel-ate">Até</Label>
                <DatePicker id="rel-ate" value={periodo.ate} onChange={(v) => setPeriodo({ ...periodo, ate: v })} />
              </div>
            </div>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {!valido
                ? "Escolha um período válido."
                : doPeriodo.length === 0
                  ? "Nenhum registro neste período."
                  : `${doPeriodo.length} ${doPeriodo.length === 1 ? "dia registrado" : "dias registrados"} no período.`}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="brand" size="sm" disabled={!valido} onClick={() => setDiarioAberto(true)}>
                Abrir relatório
              </Button>
              <CompartilharButton
                size="sm"
                disabled={!valido || doPeriodo.length === 0}
                dados={() => ({
                  titulo: `Diário de obra · ${obraNome}`,
                  texto: textoDoRelatorio(obraNome, periodo, doPeriodo),
                })}
              />
            </div>
          </section>
        )}

        <section className="space-y-3 rounded-xl border border-border bg-white p-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-ink">Passaporte da obra</h3>
          </div>
          <p className="text-sm text-muted-foreground">
            Para entregar no fim: o que ficou dentro da parede, os materiais e as garantias de cada ambiente.
          </p>
          <Button variant="brand" size="sm" asChild>
            <Link to={`/obras/${obraId}/passaporte`}>Abrir passaporte</Link>
          </Button>
        </section>
      </div>

      {financeiroAberto && (
        <RelatorioClienteDialog
          open
          onOpenChange={(v) => !v && setFinanceiroAberto(false)}
          obraId={obraId}
          obraNome={obraNome}
        />
      )}
      {diarioAberto && (
        <RelatorioDiarioDialog
          open
          onOpenChange={(v) => !v && setDiarioAberto(false)}
          obraNome={obraNome}
          periodo={periodo}
          rdos={doPeriodo}
        />
      )}
    </div>
  );
}
