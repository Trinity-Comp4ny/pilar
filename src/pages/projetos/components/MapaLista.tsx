import { STATUS_MARKER_COLORS, type ProjetoMapa } from "@/pages/mapa/constants";
import { cn } from "@/lib/utils";

function Linha({ item, onEscolher }: { item: ProjetoMapa; onEscolher: (item: ProjetoMapa) => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onEscolher(item)}
        className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-muted"
      >
        {/* Mesma forma e cor do marcador: círculo é projeto, quadrado é obra. */}
        <span
          aria-hidden
          className={cn("mt-1 size-2.5 shrink-0", item.tipo === "obra" ? "rounded-xs" : "rounded-full")}
          style={{ background: STATUS_MARKER_COLORS[item.status] ?? "hsl(var(--status-unknown))" }}
        />
        <span className="min-w-0">
          <span className="block truncate text-sm text-ink">{item.nome}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {[item.tipo === "obra" ? "Obra" : "Projeto", item.localizacao ?? item.status].join(" · ")}
          </span>
        </span>
      </button>
    </li>
  );
}

function Grupo({
  titulo,
  itens,
  onEscolher,
}: {
  titulo: string;
  itens: ProjetoMapa[];
  onEscolher: (item: ProjetoMapa) => void;
}) {
  return (
    <section aria-label={titulo}>
      <h3 className="sticky top-0 flex items-center justify-between border-b bg-card px-3 py-2 text-xs font-medium text-muted-foreground">
        {titulo} <span className="tabular-nums">{itens.length}</span>
      </h3>
      <ul className="divide-y divide-border/50">
        {itens.map((item) => (
          <Linha key={`${item.tipo}-${item.id}`} item={item} onEscolher={onEscolher} />
        ))}
      </ul>
    </section>
  );
}

/**
 * Lista ao lado do mapa (SPEC 216). O que está fora do pedaço visível continua à mão no
 * segundo grupo: escolher um ponto aproxima o mapa e, sem isso, a lista sumiria.
 */
export function MapaLista({
  itens,
  naArea,
  onEscolher,
}: {
  itens: ProjetoMapa[];
  naArea: (item: ProjetoMapa) => boolean;
  onEscolher: (item: ProjetoMapa) => void;
}) {
  const ordenados = [...itens].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const dentro = ordenados.filter(naArea);
  const fora = ordenados.filter((i) => !naArea(i));
  return (
    <div className="max-h-80 shrink-0 overflow-y-auto rounded-lg border bg-card md:max-h-none md:w-60 lg:w-72">
      <Grupo titulo="Nesta área" itens={dentro} onEscolher={onEscolher} />
      {dentro.length === 0 && (
        <p className="px-3 py-3 text-xs text-muted-foreground">Nenhum ponto neste pedaço do mapa.</p>
      )}
      {fora.length > 0 && <Grupo titulo="Fora desta área" itens={fora} onEscolher={onEscolher} />}
    </div>
  );
}
