import { cn } from "@/lib/utils";

interface ItemDaLista {
  id: string;
  tipo: "projeto" | "obra";
  nome: string;
  status: string;
  localizacao: string | null;
}

interface Acoes<T> {
  /** Cor do marcador, a mesma do mapa. */
  corDe: (item: T) => string;
  onEscolher: (item: T) => void;
}

function Linha<T extends ItemDaLista>({ item, corDe, onEscolher }: { item: T } & Acoes<T>) {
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
          style={{ background: corDe(item) }}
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

function Grupo<T extends ItemDaLista>({ titulo, itens, ...acoes }: { titulo: string; itens: T[] } & Acoes<T>) {
  return (
    <section aria-label={titulo}>
      <h3 className="sticky top-0 flex items-center justify-between border-b bg-card px-3 py-2 text-xs font-medium text-muted-foreground">
        {titulo} <span className="tabular-nums">{itens.length}</span>
      </h3>
      <ul className="divide-y divide-border/50">
        {itens.map((item) => (
          <Linha key={`${item.tipo}-${item.id}`} item={item} {...acoes} />
        ))}
      </ul>
    </section>
  );
}

/**
 * Lista ao lado do mapa (SPEC 216). O que está fora do pedaço visível continua à mão no
 * segundo grupo: escolher um ponto aproxima o mapa e, sem isso, a lista sumiria.
 */
export function MapaLista<T extends ItemDaLista>({
  itens,
  naArea,
  ...acoes
}: { itens: T[]; naArea: (item: T) => boolean } & Acoes<T>) {
  const ordenados = [...itens].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const dentro = ordenados.filter(naArea);
  const fora = ordenados.filter((i) => !naArea(i));
  return (
    <div className="max-h-80 shrink-0 overflow-y-auto rounded-lg border bg-card md:max-h-none md:w-60 lg:w-72">
      <Grupo titulo="Nesta área" itens={dentro} {...acoes} />
      {dentro.length === 0 && (
        <p className="px-3 py-3 text-xs text-muted-foreground">Nenhum ponto neste pedaço do mapa.</p>
      )}
      {fora.length > 0 && <Grupo titulo="Fora desta área" itens={fora} {...acoes} />}
    </div>
  );
}
