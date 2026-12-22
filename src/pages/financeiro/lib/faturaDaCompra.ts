import { addMonths, format, getDaysInMonth, setDate, startOfMonth } from "date-fns";

interface CicloCartao {
  dia_fechamento: number | null;
  dia_vencimento: number | null;
}

const diaNoMes = (mes: Date, dia: number) => setDate(mes, Math.min(dia, getDaysInMonth(mes)));

/**
 * Em que fatura a compra entra, para avisar antes de salvar. Mesma regra de `fatura_da_compra` no banco,
 * que é quem grava: no dia do fechamento ou depois, vai para a próxima.
 */
export function faturaDaCompra(compra: Date, cartao: CicloCartao): { mes: Date; vencimento: Date } | null {
  const fecha = cartao.dia_fechamento;
  if (!fecha) return null;
  const vence = cartao.dia_vencimento ?? fecha;
  const inicio = startOfMonth(compra);
  const iso = (d: Date) => format(d, "yyyy-MM-dd");
  const mes = iso(compra) >= iso(diaNoMes(inicio, fecha)) ? addMonths(inicio, 1) : inicio;
  return { mes, vencimento: diaNoMes(vence <= fecha ? addMonths(mes, 1) : mes, vence) };
}
