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
  /** Nomes das disciplinas ou etapas do primeiro fluxo. */
  fluxo: string[];
  primeiroPasso: string | null;
  className?: string;
}

// Só entra animado o que acabou de aparecer: a `key` estável mantém parado o que já estava.
const ENTRA = "animate-in fade-in zoom-in-95 duration-300 motion-reduce:animate-none";

/**
 * Miniatura do app que se monta a cada resposta do onboarding (SPEC 194). Mostra estrutura
 * (menu, blocos, fluxo, primeiro passo), nunca número: a conta ainda não tem dado.
 */
export function PreviaDoApp({ nome, modulos, blocos, fluxo, primeiroPasso, className }: PreviaDoAppProps) {
  return (
    <div
      role="img"
      aria-label={[
        `Prévia da sua Pilar. Menu: ${["Início", ...modulos.map((m) => MODULES[m].label)].join(", ")}.`,
        blocos.length > 0 ? `No Início, em Empresa: ${blocos.map((b) => BLOCOS[b].titulo).join(", ")}.` : "",
        fluxo.length > 0 ? `Primeiro fluxo: ${fluxo.join(", ")}.` : "",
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
          {blocos.length === 0 &&
            [0, 1].map((i) => (
              <div key={i} className="rounded-control border border-border p-2.5">
                <Linhas />
              </div>
            ))}
        </div>
        {fluxo.length > 0 && (
          <div className={cn("rounded-control border border-border p-2.5", ENTRA)}>
            <p className="mb-1.5 text-ink-soft">Seu primeiro fluxo</p>
            <div className="flex flex-wrap gap-1">
              {fluxo.map((f) => (
                <span key={f} className={cn("rounded-tag bg-surface-muted px-2 py-0.5", ENTRA)}>
                  {f}
                </span>
              ))}
            </div>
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
