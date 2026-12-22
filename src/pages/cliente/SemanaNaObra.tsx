import { Button } from "@/components/ui/button";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { formatDate } from "@/lib/format";
import { dataLocalIso } from "@/lib/registrosObra";
import type { ClienteObraDiarioDia, ClienteObraRegistro } from "./useClienteObraData";

const DIAS = 7;
const MAX_FOTOS = 6;

interface Props {
  registros: ClienteObraRegistro[];
  diario: ClienteObraDiarioDia[];
  fotosPorRegistro: Record<string, string[]>;
  urlPorFoto: Record<string, string>;
  resumo: { carregando: boolean; texto: string | null };
  onVerTudo: () => void;
}

/**
 * O que aconteceu na obra nos últimos sete dias, só com o que o escritório liberou. Semana sem
 * registro diz isso e mostra a data do último, em vez de repetir notícia velha como nova.
 */
export function SemanaNaObra({ registros, diario, fotosPorRegistro, urlPorFoto, resumo, onVerTudo }: Props) {
  const ultima = [...registros, ...diario]
    .map((r) => r.data)
    .sort()
    .at(-1);
  if (!ultima) return null;

  const corte = new Date();
  corte.setDate(corte.getDate() - DIAS);
  const desde = dataLocalIso(corte);
  const daSemana = <T extends { data: string }>(lista: T[]) => lista.filter((r) => r.data >= desde);
  const registrosDaSemana = daSemana(registros);
  const diasDaSemana = daSemana(diario);
  const textos = [...registrosDaSemana.map((r) => r.texto), ...diasDaSemana.map((d) => d.atividades)].filter(Boolean);
  const fotos = [
    ...registrosDaSemana.flatMap((r) => fotosPorRegistro[r.id] ?? []),
    ...diasDaSemana.flatMap((d) => d.fotos.flatMap((f) => urlPorFoto[f.id] ?? [])),
  ].slice(0, MAX_FOTOS);
  const texto = resumo.texto ?? textos.slice(0, 3).join(" · ");

  return (
    <section aria-label="Esta semana na obra" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-ink">Esta semana na obra</h2>
        <Button variant="ghost" size="sm" onClick={onVerTudo}>
          Ver tudo
        </Button>
      </div>
      <div className="space-y-3 rounded-xl border border-border bg-card p-4">
        {ultima < desde ? (
          <p className="text-sm text-muted-foreground">
            Nenhum registro nos últimos {DIAS} dias. O último foi em {formatDate(ultima)}.
          </p>
        ) : resumo.carregando ? (
          <Esqueleto forma="texto" linhas={2} label="Carregando o resumo da semana" />
        ) : (
          texto && <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{texto}</p>
        )}
        {fotos.length > 0 && (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {fotos.map((url, i) => (
              <img
                key={url}
                src={url}
                alt={`Foto ${i + 1} da semana na obra`}
                loading="lazy"
                className="aspect-square w-full rounded-lg object-cover"
              />
            ))}
          </div>
        )}
        {ultima >= desde && <p className="text-xs text-muted-foreground">Último registro em {formatDate(ultima)}</p>}
      </div>
    </section>
  );
}
