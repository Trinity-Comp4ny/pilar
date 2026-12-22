import { parseDate, startOfDay } from "@/lib/cronograma";
import type { FaseCronograma, ObraCronograma } from "@/pages/projetos/hooks/useObrasCronograma";
import { type EventoEstado, type PrazoEvento, addDays, fmtKey } from "@/components/calendario/eventos";

/** O que mostrar no cronograma geral. */
export type RecorteCronograma = "tudo" | "projetos" | "obras";

/** Filtros da página que também fazem sentido para obra (busca, cliente e pessoa). */
export interface FiltroObras {
  busca: string;
  clienteIds: string[];
  pessoaIds: string[];
  /** Filtro que só existe em projeto (disciplina, prioridade, prazo): as obras saem da lista. */
  soProjeto: boolean;
}

export const SEM_FILTRO_OBRAS: FiltroObras = { busca: "", clienteIds: [], pessoaIds: [], soProjeto: false };

export function filtrarObras(obras: ObraCronograma[], f: FiltroObras): ObraCronograma[] {
  if (f.soProjeto) return [];
  const termo = f.busca.trim().toLowerCase();
  return obras.filter(
    (o) =>
      (!termo || o.nome.toLowerCase().includes(termo)) &&
      (f.clienteIds.length === 0 || f.clienteIds.includes(o.cliente_id ?? "")) &&
      (f.pessoaIds.length === 0 || f.pessoaIds.includes(o.responsavel_id ?? ""))
  );
}

/** Fases da obra em ordem. Etapa que é filha de fase fica de fora. */
export function fasesDaObra(obra: ObraCronograma): FaseCronograma[] {
  return (obra.obra_frente ?? []).filter((f) => f.nivel === "fase").sort((a, b) => a.ordem - b.ordem);
}

/** Período da obra: o real quando existe, senão o previsto, senão o das fases com data. */
export function periodoDaObra(obra: ObraCronograma): { inicio: Date; fim: Date } | null {
  const fases = fasesDaObra(obra);
  const menor = fases.flatMap((f) => f.data_inicio ?? []).sort()[0];
  const maior = fases
    .flatMap((f) => f.data_fim ?? [])
    .sort()
    .at(-1);
  const inicio = parseDate(obra.data_inicio_real ?? obra.data_inicio_prevista ?? menor);
  const fim = parseDate(obra.data_fim_real ?? obra.data_fim_prevista ?? maior);
  return inicio && fim && fim >= inicio ? { inicio, fim } : null;
}

/** Passou do fim e não foi concluída. Obra paralisada tem o prazo congelado, como o projeto. */
export function obraAtrasada(obra: ObraCronograma, hoje: Date = new Date()): boolean {
  if (obra.status === "concluida" || obra.status === "paralisada" || obra.data_fim_real) return false;
  const p = periodoDaObra(obra);
  return !!p && startOfDay(hoje) > p.fim;
}

function estadoDaObra(obra: ObraCronograma, fim: Date, hoje: Date): EventoEstado {
  if (obra.status === "concluida" || obra.data_fim_real) return "concluido";
  if (obra.status === "paralisada") return "pausado";
  if (startOfDay(hoje) > fim) return "atrasado";
  return fim <= addDays(startOfDay(hoje), 7) ? "proximo" : "futuro";
}

/** Fim de cada obra como evento do calendário. */
export function buildEventosObras(obras: ObraCronograma[], hoje: Date = new Date()): PrazoEvento[] {
  return obras.flatMap((o) => {
    const p = periodoDaObra(o);
    if (!p) return [];
    return {
      id: o.id,
      data: fmtKey(p.fim),
      camada: "obra" as const,
      estado: estadoDaObra(o, p.fim, hoje),
      titulo: o.nome,
      subtitulo: "Fim da obra",
      responsavel: o.responsavel?.nome,
      status: o.status,
    };
  });
}
