import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronRight } from "lucide-react";
import { useAgentesHistorico } from "@/hooks/useAgentesServicos";
import { plural } from "@/lib/pendencias";

const SEMANA_MS = 7 * 86_400_000;

/** O que os agentes fizeram nos últimos sete dias, em uma linha. */
export function FeitoPelaPilar() {
  const { data } = useAgentesHistorico({ servico: null, soFalhas: false });
  const pagina = data?.pages[0] ?? [];
  const [agora] = useState(() => Date.now());
  const semana = pagina.filter((l) => agora - Date.parse(l.quando) < SEMANA_MS);
  if (semana.length === 0) return null;
  const falhas = semana.filter((l) => l.falha).length;
  // A primeira página vem cheia e toda da semana: há mais do que dá para contar aqui.
  const cheia = semana.length >= 50;

  return (
    <Link
      to="/agentes?aba=historico"
      className="flex items-center gap-2.5 rounded-xl border border-border/60 bg-surface-card px-4 py-3.5 text-sm text-foreground hover:bg-muted/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand"
    >
      <Check size={16} aria-hidden className="shrink-0 text-positive-strong" />
      <span className="min-w-0 flex-1">
        A Pilar fez {cheia ? "mais de " : ""}
        {plural(semana.length, "coisa", "coisas")} esta semana
        {falhas > 0 && <span className="block text-xs text-danger-strong">{plural(falhas, "falhou", "falharam")}</span>}
      </span>
      <ChevronRight size={16} aria-hidden className="shrink-0 text-muted-foreground" />
    </Link>
  );
}
