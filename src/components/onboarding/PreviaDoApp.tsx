import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { MODULES } from "@/lib/modules";
import { BLOCOS } from "@/lib/onboarding/personalizacao";
import type { FeatureModuleId as ModuleId } from "@/lib/features";

interface PreviaDoAppProps {
  nome: string;
  modulos: ModuleId[];
  /** Ids dos blocos do Início, na ordem em que vão aparecer. */
  blocos: string[];
  /** Disciplinas ou etapas do primeiro fluxo e o prazo dele, em dias úteis. */
  fluxo: { nomes: string[]; dias: number } | null;
  /** Cronogramas de obra prontos, com o prazo em dias corridos. */
  fluxosDeObra: { nome: string; dias: number }[];
  /** A pessoa vai encontrar um projeto de exemplo. */
  exemplo: boolean;
  primeiroPasso: string | null;
  className?: string;
}

// Só entra animado o que acabou de aparecer: a `key` estável mantém parado o que já estava.
const ENTRA = "animate-in fade-in zoom-in-95 duration-300 motion-reduce:animate-none";

/**
 * Miniatura do app que se monta a cada resposta do onboarding (SPEC 194). Mostra estrutura
 * (menu, blocos, fluxos, primeiro passo). O único número é o prazo dos fluxos prontos: a conta ainda não tem dado.
 */
export function PreviaDoApp({
  nome,
  modulos,
  blocos,
  fluxo,
  fluxosDeObra,
  exemplo,
  primeiroPasso,
  className,
}: PreviaDoAppProps) {
  // Contorno só enquanto não há nada montado: no celular ele empurrava os fluxos para fora da prévia.
  const vazia = blocos.length === 0 && !fluxo && fluxosDeObra.length === 0;
  return (
    <div
      role="img"
      aria-label={[
        `Prévia da sua Pilar. Menu: ${["Início", ...modulos.map((m) => MODULES[m].label)].join(", ")}.`,
        blocos.length > 0 ? `No Início, em Empresa: ${blocos.map((b) => BLOCOS[b].titulo).join(", ")}.` : "",
        fluxo ? `Primeiro fluxo: ${fluxo.nomes.join(", ")}. Cerca de ${fluxo.dias} dias úteis.` : "",
        fluxosDeObra.length > 0
          ? `Cronogramas de obra: ${fluxosDeObra.map((f) => `${f.nome}, cerca de ${f.dias} dias`).join("; ")}.`
          : "",
        exemplo ? "Um projeto de exemplo para olhar." : "",
        primeiroPasso ? `Primeiro passo: ${primeiroPasso}.` : "",
      ]
        .filter(Boolean)
        .join(" ")}
      className={cn(
        "grid grid-cols-[92px_minmax(0,1fr)] overflow-hidden rounded-xl border border-border bg-surface-card text-xs text-ink shadow-card sm:grid-cols-[120px_minmax(0,1fr)] lg:text-sm",
        className
      )}
    >
      <div className="space-y-1 border-r border-border p-2">
        <p className="rounded-control bg-brand-soft px-2 py-1.5 font-medium">Início</p>
        {modulos.map((m) => (
          <p key={m} className={cn("px-2 py-1.5", ENTRA)}>
            {MODULES[m].label}
          </p>
        ))}
      </div>
      <div className="space-y-2.5 p-3 lg:p-4">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-sm font-medium lg:text-base">Olá, {nome}</p>
          {/* As abas do Início (SPEC 179): Hoje abre primeiro, e os blocos ficam em Empresa. */}
          <p className="flex shrink-0 gap-2 text-ink-soft">
            <span>Hoje</span>
            <span className="border-b-2 border-brand font-medium text-ink">Empresa</span>
          </p>
        </div>
        {primeiroPasso && (
          <p
            key={primeiroPasso}
            className={cn(
              "flex items-center justify-between gap-2 rounded-control bg-brand px-3 py-2 font-medium",
              ENTRA
            )}
          >
            {primeiroPasso}
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          {blocos.map((b) => (
            <div key={b} className={cn("rounded-control border border-border p-2.5", ENTRA)}>
              <p className="leading-snug">{BLOCOS[b].titulo}</p>
              <Linhas />
            </div>
          ))}
          {vazia &&
            [0, 1].map((i) => (
              <div key={i} className="rounded-control border border-border p-2.5">
                <Linhas />
              </div>
            ))}
        </div>
        {fluxo && <Fluxo titulo="Seu primeiro fluxo" prazo={`cerca de ${fluxo.dias} dias úteis`} itens={fluxo.nomes} />}
        {fluxosDeObra.length > 0 && (
          <Fluxo titulo="Cronogramas de obra prontos" itens={fluxosDeObra.map((f) => `${f.nome} · ${f.dias} dias`)} />
        )}
        {exemplo && (
          <div
            className={cn("flex items-center justify-between gap-2 rounded-control border border-border p-2.5", ENTRA)}
          >
            <p>Projeto de exemplo</p>
            <span className="rounded-tag bg-surface-muted px-2 py-0.5 text-ink-soft">Em andamento</span>
          </div>
        )}
      </div>
    </div>
  );
}

function Linhas() {
  return (
    <>
      <span className="mt-2 block h-1.5 rounded-full bg-surface-muted" />
      <span className="mt-1.5 block h-1.5 w-3/5 rounded-full bg-surface-muted" />
    </>
  );
}

function Fluxo({ titulo, prazo, itens }: { titulo: string; prazo?: string; itens: string[] }) {
  return (
    <div className={cn("rounded-control border border-border p-2.5", ENTRA)}>
      <div className="mb-1.5 flex flex-wrap justify-between gap-x-2 text-ink-soft">
        <p>{titulo}</p>
        {prazo && <p>{prazo}</p>}
      </div>
      <div className="flex flex-wrap gap-1">
        {itens.map((f) => (
          <span key={f} className={cn("rounded-tag bg-surface-muted px-2 py-0.5", ENTRA)}>
            {f}
          </span>
        ))}
      </div>
    </div>
  );
}
