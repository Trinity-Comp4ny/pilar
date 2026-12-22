import { formatDateLocal } from "@/lib/businessDays";
import { fimDaSemana } from "@/lib/semana";

/** Trabalho aberto de uma pessoa: disciplina de projeto ou tarefa. */
export type TrabalhoAberto = {
  pessoaId: string;
  prazo: string | null;
  projetoId: string | null;
  obraId: string | null;
};
export type Carga = { projetos: number; obras: number; semana: number; atrasadas: number };

/** Carga contada em entregas com prazo, não em horas: hora prevista quase nunca está preenchida. */
export function calcularCargas(trabalhos: TrabalhoAberto[], agora: Date = new Date()): Map<string, Carga> {
  const hoje = formatDateLocal(agora);
  const domingo = fimDaSemana(agora);
  const acumulado = new Map<string, { projetos: Set<string>; obras: Set<string>; semana: number; atrasadas: number }>();
  for (const t of trabalhos) {
    const c = acumulado.get(t.pessoaId) ?? { projetos: new Set(), obras: new Set(), semana: 0, atrasadas: 0 };
    if (t.projetoId) c.projetos.add(t.projetoId);
    if (t.obraId) c.obras.add(t.obraId);
    const prazo = t.prazo?.slice(0, 10);
    if (prazo && prazo < hoje) c.atrasadas++;
    else if (prazo && prazo <= domingo) c.semana++;
    acumulado.set(t.pessoaId, c);
  }
  return new Map([...acumulado].map(([id, c]) => [id, { ...c, projetos: c.projetos.size, obras: c.obras.size }]));
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function ondeTrabalha(c: Carga | undefined): string | null {
  if (!c) return null;
  return (
    [c.projetos > 0 && plural(c.projetos, "projeto", "projetos"), c.obras > 0 && plural(c.obras, "obra", "obras")]
      .filter(Boolean)
      .join(" · ") || null
  );
}

export const textoSemana = (n: number) => (n === 0 ? "Nada até domingo" : plural(n, "entrega", "entregas"));
export const textoAtrasadas = (n: number) => plural(n, "atrasada", "atrasadas");

/** Quem mais precisa de ajuda: só quem tem atraso e ainda tem entrega na semana. */
export function maisApertada(cargas: Map<string, Carga>): { pessoaId: string; carga: Carga } | null {
  let pior: { pessoaId: string; carga: Carga } | null = null;
  for (const [pessoaId, carga] of cargas) {
    if (carga.atrasadas === 0 || carga.semana === 0) continue;
    const soma = carga.atrasadas + carga.semana;
    if (!pior || soma > pior.carga.atrasadas + pior.carga.semana) pior = { pessoaId, carga };
  }
  return pior;
}
