import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ detalhe: {} as Record<string, unknown> }));
vi.mock("@/hooks/useFornecedorDetalhe", () => ({ useFornecedorDetalhe: () => h.detalhe }));

import { PainelFornecedor } from "./PainelFornecedor";

const FORNECEDOR = { id: "f1", nome: "Concreto Forte", cnpj: "11222333000181", categorias: ["Concreto"] };
const compra = (n: number) => ({
  lancamentoId: `c${n}`,
  obraId: "o1",
  obraNome: "Casa Sol",
  data: "2026-12-10",
  descricao: `Compra ${n}`,
  valor: 100,
  frente: null,
  comprovanteUrl: null,
});

const montar = (extra: Partial<React.ComponentProps<typeof PainelFornecedor>> = {}) => {
  const props = { onFechar: vi.fn(), onAbrirFicha: vi.fn(), ...extra };
  render(<PainelFornecedor fornecedor={FORNECEDOR} ano={2026} compras={undefined} entregas={undefined} {...props} />);
  return props;
};

describe("PainelFornecedor", () => {
  beforeEach(() => {
    h.detalhe = { isPending: false, isError: false, data: { cotacoes: [], compras: [] }, refetch: vi.fn() };
  });

  it("mostra números, as 5 últimas compras e a situação da cotação", async () => {
    h.detalhe.data = {
      compras: [1, 2, 3, 4, 5, 6].map(compra),
      cotacoes: [
        {
          propostaId: "p1",
          cotacaoId: "k",
          obraId: "o1",
          obraNome: "Casa Sol",
          descricao: "Laje",
          valor: 50,
          status: "venceu",
          itens: [],
        },
      ],
    };
    const { onAbrirFicha } = montar({
      compras: { comprado: 600, obras: 1, nota: 4.5 },
      entregas: { entregues: 2, atrasoMedio: 2, atrasadas: 1 },
    });
    expect(screen.getByText("5 de 6")).toBeInTheDocument();
    expect(screen.queryByText("Compra 6")).not.toBeInTheDocument();
    expect(screen.getByText("Venceu · Casa Sol")).toBeInTheDocument();
    expect(screen.getByText("4,5")).toBeInTheDocument();
    expect(screen.getByText("+2 dias")).toBeInTheDocument();
    expect(screen.getByText("1 em atraso")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Abrir ficha completa/ }));
    expect(onAbrirFicha).toHaveBeenCalled();
  });

  it("sem histórico e sem permissão: explica o vazio e não oferece Editar", () => {
    montar();
    expect(screen.getByText("Nenhuma cotação ou compra")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar" })).not.toBeInTheDocument();
  });

  it("erro no histórico oferece tentar de novo e mantém o resto", async () => {
    h.detalhe = { ...h.detalhe, isError: true, data: undefined };
    montar();
    expect(screen.getByText("Sem avaliação")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(h.detalhe.refetch).toHaveBeenCalled();
  });
});
