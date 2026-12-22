import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { Fatura } from "../hooks/useFaturas";

vi.mock("../hooks/useFaturas", () => ({ useDespesasFatura: () => ({ data: [] }) }));

import { FaturaDetailDialog } from "./FaturaDetailDialog";

const fatura = (p: Partial<Fatura>): Fatura => ({
  id: "f",
  cartao_id: "k1",
  cartao_nome: "Visa",
  cartao_cor: null,
  mes_referencia: 10,
  ano_referencia: 2099,
  data_inicio: "2099-09-06",
  data_fim: "2099-10-05",
  data_vencimento: "2099-10-15",
  status: "Fechada",
  data_pagamento: null,
  conta_pagamento_id: null,
  conta_pagamento_nome: null,
  valor_total: 1000,
  valor_pago: 0,
  qtd_despesas: 4,
  ...p,
});

function abrir(p: Partial<Fatura>) {
  const onPagar = vi.fn();
  render(<FaturaDetailDialog fatura={fatura(p)} open onOpenChange={vi.fn()} onPagar={onPagar} />);
  return onPagar;
}

describe("FaturaDetailDialog", () => {
  it("fatura fechada se paga", () => {
    const onPagar = abrir({});
    fireEvent.click(screen.getByRole("button", { name: "Pagar fatura" }));
    expect(onPagar).toHaveBeenCalled();
  });

  it("fatura aberta dá para adiantar, dizendo quando fecha", () => {
    const onPagar = abrir({ status: "Aberta" });
    expect(screen.getByText("Fecha em 05/10/2099. Compras novas entram no saldo.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Adiantar pagamento" }));
    expect(onPagar).toHaveBeenCalled();
  });

  it("paga ou sem valor não oferece pagamento", () => {
    abrir({ status: "Paga", valor_pago: 1000 });
    expect(screen.queryByRole("button", { name: /pag/i })).not.toBeInTheDocument();
  });
});
