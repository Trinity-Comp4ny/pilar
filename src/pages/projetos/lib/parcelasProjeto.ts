import { addMonths, format, parseISO } from "date-fns";

export interface ParcelaRascunho {
  /** yyyy-MM-dd */
  data: string;
  valor: number;
}

const centavos = (v: number) => Math.round(v * 100);

/** Plano inicial: entrada (se houver) e o resto em parcelas mensais iguais. A última fecha os centavos. */
export function montarParcelas({
  total,
  entrada,
  dataEntrada,
  quantidade,
  primeira,
}: {
  total: number;
  entrada: number;
  dataEntrada: string;
  quantidade: number;
  primeira: string;
}): ParcelaRascunho[] {
  const temEntrada = entrada > 0;
  const resto = Math.max(0, centavos(total) - (temEntrada ? centavos(entrada) : 0));
  const cada = Math.floor(resto / quantidade);
  const inicio = parseISO(primeira);
  const mensais =
    resto === 0
      ? []
      : Array.from({ length: quantidade }, (_, i) => ({
          data: format(addMonths(inicio, i), "yyyy-MM-dd"),
          valor: (i === quantidade - 1 ? resto - cada * (quantidade - 1) : cada) / 100,
        }));
  return temEntrada ? [{ data: dataEntrada, valor: centavos(entrada) / 100 }, ...mensais] : mensais;
}

/** Quanto falta (positivo) ou passa (negativo) do saldo do contrato, em reais. */
export function diferencaDoSaldo(parcelas: ParcelaRascunho[], saldo: number): number {
  return (centavos(saldo) - parcelas.reduce((s, p) => s + centavos(p.valor), 0)) / 100;
}
