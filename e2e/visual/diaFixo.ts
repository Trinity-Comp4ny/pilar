import type { Page } from "@playwright/test";

const DIA_MS = 864e5;
const TERCA = 2;

/** Última terça-feira (ou hoje, se for terça), ao meio-dia UTC, e quantos dias ela ficou para trás. */
export function tercaDeReferencia(agora: Date) {
  const atras = (agora.getUTCDay() - TERCA + 7) % 7;
  const meioDia = Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate(), 12);
  return { terca: new Date(meioDia - atras * DIA_MS), atras };
}

export function recuarPrazo(prazo: string | null, dias: number) {
  if (!prazo) return prazo;
  const dia = new Date(`${prazo.slice(0, 10)}T12:00:00Z`).getTime() - dias * DIA_MS;
  return new Date(dia).toISOString().slice(0, 10) + prazo.slice(10);
}

/**
 * Tarefas agrupa por "Esta semana" e "Depois" e o seed usa prazo relativo a hoje, então a mesma
 * tarefa trocava de grupo conforme o dia da semana (23/12: referência de terça reprovou na quarta).
 * A tela passa a ver sempre uma terça, com os prazos recuados junto: a distância não muda.
 * O relógio volta, nunca avança, para a sessão do login não parecer vencida.
 */
export async function fixarDiaDaSemana(page: Page) {
  const { terca, atras } = tercaDeReferencia(new Date());
  await page.clock.setFixedTime(terca);
  await page.route("**/rest/v1/tarefas?*", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const response = await route.fetch();
    const corpo = await response.json();
    const json = Array.isArray(corpo)
      ? corpo.map((t) => ("prazo" in t ? { ...t, prazo: recuarPrazo(t.prazo, atras) } : t))
      : corpo;
    await route.fulfill({ response, json });
  });
}
