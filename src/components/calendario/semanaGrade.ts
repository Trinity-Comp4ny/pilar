import { type PrazoEvento, fmtKey } from "./eventos";

/** Altura de uma hora na grade da semana, em px. */
export const ALTURA_HORA = 48;
/** Altura mínima de um bloco, para evento curto continuar clicável. */
const MINUTOS_MINIMOS = 25;

export interface BlocoSemana {
  evento: PrazoEvento;
  /** Minutos desde 00:00 (já cortado ao dia). */
  inicioMin: number;
  fimMin: number;
  /** Coluna dentro do grupo de eventos que se sobrepõem, e quantas colunas o grupo tem. */
  coluna: number;
  colunas: number;
}

/** Evento com hora marcada (reunião): tem início e fim e não é dia inteiro. */
export function temHorario(e: PrazoEvento): boolean {
  return !!e.inicio && !!e.fim;
}

function minutosNoDia(iso: string, dia: string, fimDoDia: boolean): number {
  const d = new Date(iso);
  if (fmtKey(d) !== dia) return fimDoDia && fmtKey(d) > dia ? 24 * 60 : 0;
  return d.getHours() * 60 + d.getMinutes();
}

/**
 * Distribui os eventos com hora de UM dia em colunas, para que os que se
 * sobrepõem fiquem lado a lado (como no Google Agenda).
 */
export function posicionarDia(eventos: PrazoEvento[], dia: string): BlocoSemana[] {
  const itens = eventos
    .filter(temHorario)
    .map((evento) => {
      const inicioMin = minutosNoDia(evento.inicio!, dia, false);
      const fimBruto = minutosNoDia(evento.fim!, dia, true);
      return { evento, inicioMin, fimMin: Math.max(fimBruto, inicioMin + MINUTOS_MINIMOS) };
    })
    .sort((a, b) => a.inicioMin - b.inicioMin || b.fimMin - a.fimMin);

  const blocos: BlocoSemana[] = [];
  let grupo: BlocoSemana[] = [];
  let fimDoGrupo = -1;
  const fechar = () => {
    const colunas = grupo.reduce((m, b) => Math.max(m, b.coluna + 1), 1);
    for (const b of grupo) b.colunas = colunas;
    blocos.push(...grupo);
    grupo = [];
  };

  for (const it of itens) {
    if (grupo.length > 0 && it.inicioMin >= fimDoGrupo) {
      fechar();
      fimDoGrupo = -1;
    }
    // Primeira coluna cujo último evento já terminou.
    const fimPorColuna: number[] = [];
    for (const b of grupo) fimPorColuna[b.coluna] = Math.max(fimPorColuna[b.coluna] ?? 0, b.fimMin);
    let coluna = fimPorColuna.findIndex((fim) => fim <= it.inicioMin);
    if (coluna === -1) coluna = fimPorColuna.length;
    grupo.push({ ...it, coluna, colunas: 1 });
    fimDoGrupo = Math.max(fimDoGrupo, it.fimMin);
  }
  if (grupo.length > 0) fechar();
  return blocos;
}

/** Posição vertical (px) de um minuto do dia na grade. */
export function topoDoMinuto(min: number): number {
  return (min / 60) * ALTURA_HORA;
}
