import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCurrencyInput } from "@/lib/currencyUtils";
import { formatDecimal } from "@/lib/format";
import type { PropostaFormulario } from "../../hooks/usePropostaFormulario";
import { CalculadoraMargemCampo } from "../CalculadoraMargemCampo";
import { DisciplinasEditor } from "../DisciplinasEditor";
import { SomaDisciplinasAviso } from "../SomaDisciplinasAviso";

export function PassoValores({ f }: { f: PropostaFormulario }) {
  const { form, setForm, valorDisplay, setValorDisplay, totais, margem } = f;
  const obra = form.tipo === "obra";

  return (
    <div className="space-y-4">
      <Card className="space-y-4 rounded-xl p-4 shadow-none">
        <h2 className="text-sm font-semibold">Valores e prazo</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="proposta-valor">Valor Proposto</Label>
            <Input
              id="proposta-valor"
              value={valorDisplay}
              onChange={(e) => setValorDisplay(formatCurrencyInput(e.target.value))}
              placeholder={totais.totalValor ? formatDecimal(totais.totalValor) : "R$ 0,00"}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="proposta-prazo">Prazo (dias)</Label>
            <Input
              id="proposta-prazo"
              type="number"
              min={0}
              value={form.prazo_estimado_dias || ""}
              placeholder={f.prazoCalculado ? String(f.prazoCalculado) : ""}
              onChange={(e) => {
                const n = parseInt(e.target.value);
                setForm({ ...form, prazo_estimado_dias: Number.isNaN(n) ? undefined : Math.max(0, n) });
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Validade da proposta</Label>
            <DatePicker value={form.validade || ""} onChange={(v) => setForm({ ...form, validade: v || undefined })} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Sem valor digitado, vale a soma das disciplinas. A proposta expira depois da validade (padrão: 30 dias).
        </p>
        <SomaDisciplinasAviso
          totalValor={totais.totalValor}
          diverge={f.diverge}
          onUsarSoma={() => setValorDisplay(formatDecimal(totais.totalValor))}
        />
      </Card>

      {!obra && (
        <Card className="space-y-3 rounded-xl p-4 shadow-none">
          <h2 className="text-sm font-semibold">Custo interno</h2>
          <p className="text-xs text-muted-foreground">
            Horas e custo por disciplina. Só o escritório vê; o cliente não recebe.
          </p>
          <DisciplinasEditor rows={f.linhas} onChange={f.setLinhas} />
        </Card>
      )}

      {margem.ativo && (
        <Card className="rounded-xl p-4 shadow-none">
          <CalculadoraMargemCampo
            margem={margem}
            obra={obra}
            custo={f.custo}
            precoTabela={f.valorTotal}
            onAplicarPreco={(v) => setValorDisplay(formatDecimal(v))}
            disabled={false}
          />
        </Card>
      )}
    </div>
  );
}
