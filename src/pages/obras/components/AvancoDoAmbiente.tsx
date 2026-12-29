import { useState } from "react";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  avancoDoAmbiente,
  ETAPAS,
  FAIXAS,
  SITUACOES,
  situacaoDaEtapa,
  textoDoAvanco,
  type AmbienteSalvo,
  type EtapaId,
  type EtapaMarcada,
  type SituacaoEtapa,
} from "@/pages/obras/lib/avancoPorAmbiente";

type EtapasProps = {
  marcadas: EtapaMarcada[];
  /** Ausente: só leitura. */
  onMarcar?: (etapa: EtapaId, situacao: SituacaoEtapa) => Promise<unknown>;
};

/** As etapas do ambiente tocado na planta (spec 220). */
export function EtapasDoAmbiente({ marcadas, onMarcar }: EtapasProps) {
  const [salvando, setSalvando] = useState<{ etapa: EtapaId; situacao: SituacaoEtapa } | null>(null);
  const marcar = async (etapa: EtapaId, situacao: SituacaoEtapa) => {
    setSalvando({ etapa, situacao });
    try {
      await onMarcar?.(etapa, situacao);
    } finally {
      setSalvando(null);
    }
  };
  return (
    <div className="border-t px-4 py-3 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-medium text-ink">Andamento</p>
        <p className="font-semibold tabular-nums text-ink">{textoDoAvanco(avancoDoAmbiente(marcadas))}</p>
      </div>
      <ul className="mt-1">
        {ETAPAS.map((e) => {
          const situacao = salvando?.etapa === e.id ? salvando.situacao : situacaoDaEtapa(marcadas, e.id);
          return (
            <li key={e.id} className="flex items-center justify-between gap-3 py-1">
              <span className="text-ink">{e.nome}</span>
              {onMarcar ? (
                <Select
                  value={situacao}
                  disabled={!!salvando}
                  onValueChange={(v) => void marcar(e.id, v as SituacaoEtapa)}
                >
                  <SelectTrigger className="h-9 w-40" aria-label={`Situação: ${e.nome}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SITUACOES.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <span className="text-muted-foreground">{SITUACOES.find((s) => s.id === situacao)?.nome}</span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-1 text-xs text-muted-foreground">Em execução conta como metade da etapa.</p>
    </div>
  );
}

type ResumoProps = {
  nomes: string[];
  avancos: (number | null)[];
  semAmbiente: AmbienteSalvo[];
  selecionado?: number;
  onSelecionar: (i: number) => void;
};

/** Legenda e lista dos ambientes do pavimento: o cômodo pequeno demais para o texto aparece aqui. */
export function AvancoDoPavimento({ nomes, avancos, semAmbiente, selecionado, onSelecionar }: ResumoProps) {
  const prontos = avancos.filter((a) => a === 100).length;
  const semMarcacao = avancos.filter((a) => a === null).length;
  return (
    <div className="space-y-3 border-t p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="text-sm text-ink">
          <span className="font-medium">
            {prontos} de {nomes.length} {nomes.length === 1 ? "ambiente pronto" : "ambientes prontos"}
          </span>
          {semMarcacao > 0 && <span className="text-muted-foreground"> · {semMarcacao} sem marcação</span>}
        </p>
        <ul aria-label="Legenda do avanço" className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {FAIXAS.map((f) => (
            <li key={f.nome} className="flex items-center gap-1.5">
              <span aria-hidden className="h-3 w-3 overflow-hidden rounded-sm border">
                <span className="block h-full bg-brand" style={{ opacity: f.opacidade }} />
              </span>
              {f.nome}
            </li>
          ))}
        </ul>
      </div>
      <ul aria-label="Avanço por ambiente" className="grid gap-x-6 sm:grid-cols-2 xl:grid-cols-3">
        {nomes.map((nome, i) => (
          <li key={`${nome}-${i}`}>
            <button
              type="button"
              aria-pressed={selecionado === i}
              onClick={() => onSelecionar(i)}
              className={cn(
                "w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-muted",
                selecionado === i && "bg-muted"
              )}
            >
              <span className="flex items-baseline justify-between gap-3">
                <span className="truncate text-ink">{nome}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{textoDoAvanco(avancos[i])}</span>
              </span>
              <Progress value={avancos[i] ?? 0} className="mt-1.5 h-1" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {semAmbiente.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Marcados numa leitura anterior e sem lugar na planta atual:{" "}
          {semAmbiente
            .map((s) => `${s.nome} (${s.pavimento}, ${textoDoAvanco(avancoDoAmbiente(s.obra_ambiente_etapa))})`)
            .join(", ")}
          .
        </p>
      )}
    </div>
  );
}
