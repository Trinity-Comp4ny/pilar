import { dataLocalIso } from "@/lib/registrosObra";
import type { ObraRegistro } from "@/pages/obras/hooks/useObraRegistros";

/** Os últimos 7 dias contados nos registros da obra. Só número medido, nada estimado. */
export function SemanaNoCanteiro({ registros, hoje = new Date() }: { registros: ObraRegistro[]; hoje?: Date }) {
  const desde = new Date(hoje);
  desde.setDate(desde.getDate() - 6);
  const inicio = dataLocalIso(desde);
  const semana = registros.filter((r) => r.data_registro >= inicio);
  if (semana.length === 0) return null;

  const numeros = [
    ["Registros", semana.length],
    ["Dias com registro", `${new Set(semana.map((r) => r.data_registro)).size} de 7`],
    ["Pessoas que registraram", new Set(semana.map((r) => r.autor_nome)).size],
    ["Fotos", semana.reduce((n, r) => n + r.fotos.length, 0)],
  ] as const;

  return (
    <section aria-labelledby="semana-canteiro" className="space-y-3 rounded-xl border border-border bg-card p-4">
      <h3 id="semana-canteiro" className="text-sm font-semibold text-ink">
        Últimos 7 dias no canteiro
      </h3>
      <dl className="space-y-2 text-sm">
        {numeros.map(([rotulo, valor]) => (
          <div key={rotulo} className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">{rotulo}</dt>
            <dd className="font-medium tabular-nums text-ink">{valor}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
