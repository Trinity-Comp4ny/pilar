import { PontoStatus } from "@/components/StatusBadge";

/** Diz por que comparar só o valor enganaria. Não escolhe nem corrige nada. */
export function AvisoNaoEquivalente({ diferencas, editavel }: { diferencas: string[]; editavel: boolean }) {
  if (!diferencas.length) return null;
  return (
    <div role="note" className="mb-3 space-y-1 rounded-lg border border-border p-3 text-sm">
      <PontoStatus tom="attention" className="font-medium text-ink">
        As propostas não são equivalentes
      </PontoStatus>
      <ul className="space-y-0.5 text-muted-foreground">
        {diferencas.map((d) => (
          <li key={d}>{d}</li>
        ))}
      </ul>
      {editavel && <p className="text-muted-foreground">Edite a proposta para igualar os itens antes de escolher.</p>}
    </div>
  );
}
