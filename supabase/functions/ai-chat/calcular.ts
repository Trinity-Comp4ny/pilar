/**
 * Conta entre resultados (SPEC 213): margem, variação, custo por m², participação. O modelo escolhe a
 * operação; quem calcula é o código, e só com números que já vieram de uma consulta ou da pergunta.
 */
import { z } from "../_shared/schemas.ts";
import { hojeNoEscritorio } from "../_shared/consulta-dados/motor.ts";
import { numerosSemOrigem } from "./conferencia.ts";
import type { Observacao } from "./investigar.ts";

export const ArgsCalcular = z.object({
  o_que: z.string().trim().min(3).max(160),
  operacao: z.enum(["somar", "subtrair", "multiplicar", "dividir", "percentual"]),
  a: z.number().finite(),
  b: z.number().finite(),
});

/** Constantes de calendário que podem entrar numa conta sem vir de consulta. */
const CONSTANTES = new Set([2, 4, 5, 7, 8, 12, 30, 52, 100, 365]);

const escrever = (n: number) =>
  Math.abs(n).toLocaleString("pt-BR", { maximumFractionDigits: 4, useGrouping: Math.abs(n) >= 1000 });

export function calcular(raw: Record<string, unknown>, anteriores: Observacao[], pergunta: string) {
  const { o_que, operacao, a, b } = ArgsCalcular.parse(raw);
  const semOrigem = [a, b].filter(
    (n) =>
      !CONSTANTES.has(n) &&
      n !== 0 &&
      numerosSemOrigem(escrever(n), anteriores, pergunta, hojeNoEscritorio()).length > 0
  );
  if (semOrigem.length > 0) {
    throw new Error(
      `${semOrigem.join(" e ")} não veio de nenhuma consulta anterior. Consulte primeiro e calcule na rodada seguinte.`
    );
  }
  if ((operacao === "dividir" || operacao === "percentual") && b === 0) throw new Error("não dá para dividir por zero");
  const bruto = {
    somar: a + b,
    subtrair: a - b,
    multiplicar: a * b,
    dividir: b === 0 ? 0 : a / b,
    percentual: b === 0 ? 0 : (a / b) * 100,
  }[operacao];
  const resultado = Math.round(bruto * 100) / 100;
  return { o_que, operacao, a, b, resultado, ...(operacao === "percentual" && { unidade: "%" }) };
}
