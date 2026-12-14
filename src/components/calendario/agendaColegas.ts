import type { EventoColega } from "@/hooks/useGoogleAgenda";
import { type PrazoEvento, fmtKey } from "./eventos";

/** Cor por pessoa na agenda da equipe: só tokens de gráfico, em rodízio. */
export const PALETA_COLEGAS = [
  { swatch: "bg-chart-info", classe: "bg-chart-info/15 border-chart-info text-ink" },
  { swatch: "bg-chart-warning-alt", classe: "bg-chart-warning-alt/15 border-chart-warning-alt text-ink" },
  { swatch: "bg-chart-info-alt", classe: "bg-chart-info-alt/15 border-chart-info-alt text-ink" },
  { swatch: "bg-chart-success-alt", classe: "bg-chart-success-alt/15 border-chart-success-alt text-ink" },
  { swatch: "bg-chart-danger", classe: "bg-chart-danger/15 border-chart-danger text-ink" },
  { swatch: "bg-chart-neutral", classe: "bg-chart-neutral/20 border-chart-neutral text-ink" },
] as const;

export interface ColegaSelecionado {
  usuarioId: string;
  nome: string;
  /** Posição na paleta, fixa por pessoa enquanto ela estiver na lista. */
  cor: number;
  visivel: boolean;
}

/** Próxima cor da paleta que ninguém na lista usa (rodízio quando acabam). */
export function proximaCor(selecionados: ColegaSelecionado[]): number {
  const usadas = new Set(selecionados.map((c) => c.cor));
  const livre = PALETA_COLEGAS.findIndex((_, i) => !usadas.has(i));
  return livre >= 0 ? livre : selecionados.length % PALETA_COLEGAS.length;
}

/** Reuniões de colegas viram eventos somente leitura, na cor da pessoa. Dia inteiro vai para a faixa "dia todo". */
export function buildEventosColegas(eventos: EventoColega[], selecionados: ColegaSelecionado[]): PrazoEvento[] {
  const porId = new Map(selecionados.filter((c) => c.visivel).map((c) => [c.usuarioId, c]));
  return eventos.flatMap((e) => {
    const colega = porId.get(e.usuarioId);
    if (!colega) return [];
    const primeiroNome = colega.nome.split(" ")[0];
    return [
      {
        id: `colega-${e.id}`,
        data: fmtKey(new Date(e.inicio)),
        camada: "reuniao" as const,
        estado: "compromisso" as const,
        titulo: `${primeiroNome}: ${e.titulo}`,
        status: "",
        colega: { id: colega.usuarioId, nome: colega.nome, classe: PALETA_COLEGAS[colega.cor].classe },
        ...(e.diaInteiro ? {} : { inicio: e.inicio, fim: e.fim }),
      },
    ];
  });
}
