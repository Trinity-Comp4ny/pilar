import { useState } from "react";
import { Link } from "react-router-dom";
import { useEventosAgenda, useStatusAgenda } from "@/hooks/useGoogleAgenda";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDateLocal } from "@/lib/businessDays";
import { plural } from "@/lib/pendencias";
import { cn } from "@/lib/utils";
import type { PainelGestao } from "@/pages/inicio/hooks/usePainelGestao";
import { Bloco, Nada } from "./Bloco";

const LIMITE = 5;
const DIA = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });

type Linha = { id: string; quando: string; titulo: string; para: string; atrasado?: boolean };

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Sete dias a partir de hoje, com agenda e entregas juntas. Atrasado aparece em hoje. */
export function SuaSemana({ data }: { data: PainelGestao }) {
  const { can } = usePermissions();
  const projetos = can("projetos");
  const { data: status } = useStatusAgenda();
  const conectado = !!status?.conectado;
  const { data: eventos } = useEventosAgenda(conectado);
  const [escolhido, setEscolhido] = useState(0);
  if (!projetos && !conectado) return null;

  const dias = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const chave = formatDateLocal(d);
    const agenda: Linha[] = (eventos ?? [])
      .filter((e) => (e.dia_inteiro ? e.inicio.slice(0, 10) : formatDateLocal(new Date(e.inicio))) === chave)
      .map((e) => ({
        id: e.id,
        quando: e.dia_inteiro ? "O dia" : hora(e.inicio),
        titulo: e.titulo,
        para: "/gestao/agenda",
      }));
    const entregas: Linha[] = projetos
      ? data.projetos.prazos15Dias
          .filter((p) => (i === 0 ? p.dias <= 0 : p.dias === i))
          .map((p) => ({
            id: p.disciplinaId,
            quando: p.dias < 0 ? `há ${plural(-p.dias, "dia", "dias")}` : "Entrega",
            titulo: `${p.disciplina}, ${p.projeto}`,
            para: `/projetos/${p.projetoId}#disciplinas`,
            atrasado: p.dias < 0,
          }))
      : [];
    return { chave, semana: DIA.format(d).replace(".", ""), numero: d.getDate(), linhas: [...entregas, ...agenda] };
  });
  const linhas = dias[escolhido].linhas;

  return (
    <Bloco
      titulo="Sua semana"
      ver={
        conectado
          ? { rotulo: "Ver agenda", para: "/gestao/agenda" }
          : { rotulo: "Ver disciplinas", para: "/projetos/disciplinas" }
      }
    >
      <div className="grid grid-cols-7 gap-1 px-3 py-2">
        {dias.map((d, i) => (
          <button
            key={d.chave}
            type="button"
            aria-pressed={i === escolhido}
            aria-label={`${d.semana} ${d.numero}, ${plural(d.linhas.length, "item", "itens")}`}
            onClick={() => setEscolhido(i)}
            className={cn(
              "flex min-h-14 flex-col items-center justify-center gap-1 rounded-control focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
              i === escolhido ? "bg-ink text-white" : "text-foreground hover:bg-muted/60"
            )}
          >
            <span className="text-xs capitalize">{d.semana}</span>
            <span className="text-sm font-semibold tabular-nums">{d.numero}</span>
            <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", d.linhas.length > 0 && "bg-brand")} />
          </button>
        ))}
      </div>
      {linhas.length === 0 ? (
        <Nada>Nada marcado.</Nada>
      ) : (
        <ul className="pb-2">
          {linhas.slice(0, LIMITE).map((l) => (
            <li key={l.id}>
              <Link to={l.para} className="flex gap-3 px-4 py-1.5 text-sm hover:bg-muted/40">
                <span
                  className={cn(
                    "w-16 shrink-0 tabular-nums",
                    l.atrasado ? "text-danger-strong" : "text-muted-foreground"
                  )}
                >
                  {l.quando}
                </span>
                <span className="min-w-0 truncate text-foreground">{l.titulo}</span>
              </Link>
            </li>
          ))}
          {linhas.length > LIMITE && (
            <li className="px-4 py-1.5 text-xs text-muted-foreground">e mais {linhas.length - LIMITE}</li>
          )}
        </ul>
      )}
    </Bloco>
  );
}
