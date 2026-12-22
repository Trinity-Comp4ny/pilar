import { useState } from "react";
import { X } from "lucide-react";
import { MoneyInput } from "@/components/forms/MoneyInput";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatValorToInput, parseCurrencyString } from "@/lib/currencyUtils";
import type { ProjetoLido } from "../lib/importarProjetos";

interface Props {
  projeto: ProjetoLido;
  onChange: (p: ProjetoLido) => void;
  veValor: boolean;
}

/** O projeto lido da proposta, com tudo editável antes de criar. */
export function ConferirProposta({ projeto, onChange, veValor }: Props) {
  // O texto do campo é daqui: a máscara precisa dele enquanto a pessoa digita.
  const [valor, setValor] = useState(projeto.valor ? formatValorToInput(projeto.valor) : "");
  const mudar = (parcial: Partial<ProjetoLido>) => onChange({ ...projeto, ...parcial });

  return (
    <div className="space-y-4">
      {(projeto.repetido || projeto.avisos.length > 0) && (
        <p className="text-sm text-warning-strong">
          {[projeto.repetido && "Já existe um projeto com este nome.", ...projeto.avisos].filter(Boolean).join(" ")}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="trazer-nome">Nome do projeto</Label>
          <Input id="trazer-nome" value={projeto.nome} onChange={(e) => mudar({ nome: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="trazer-cliente">Cliente</Label>
          <Input
            id="trazer-cliente"
            value={projeto.cliente ?? ""}
            onChange={(e) => mudar({ cliente: e.target.value || null })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="trazer-local">Local</Label>
          <Input
            id="trazer-local"
            value={projeto.local ?? ""}
            onChange={(e) => mudar({ local: e.target.value || null })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="trazer-inicio">Início</Label>
          <DatePicker id="trazer-inicio" value={projeto.inicio ?? ""} onChange={(v) => mudar({ inicio: v || null })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="trazer-previsao">Prazo</Label>
          <DatePicker
            id="trazer-previsao"
            value={projeto.previsao ?? ""}
            minDate={projeto.inicio ?? undefined}
            onChange={(v) => mudar({ previsao: v || null })}
          />
        </div>
        {veValor && (
          <div className="space-y-1.5">
            <Label htmlFor="trazer-valor">Valor</Label>
            <MoneyInput
              id="trazer-valor"
              value={valor}
              onChange={(v) => {
                setValor(v);
                mudar({ valor: parseCurrencyString(v) || null });
              }}
            />
          </div>
        )}
      </div>
      {projeto.disciplinas.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Disciplinas</p>
          <ul className="flex flex-wrap gap-2">
            {projeto.disciplinas.map((d) => (
              <li key={d} className="flex items-center gap-1 rounded-md bg-muted pl-3 text-sm">
                {d}
                <button
                  type="button"
                  aria-label={`Tirar ${d}`}
                  className="grid size-9 place-items-center rounded-md text-ink-soft hover:text-ink focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-black/20"
                  onClick={() => mudar({ disciplinas: projeto.disciplinas.filter((x) => x !== d) })}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">As que estão no seu fluxo já entram com as tarefas dele.</p>
        </div>
      )}
    </div>
  );
}
