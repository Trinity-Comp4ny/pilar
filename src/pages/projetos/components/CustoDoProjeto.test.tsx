import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const consulta = vi.hoisted(() => ({ valor: {} as Record<string, unknown> }));
vi.mock("../hooks/useRentabilidade", () => ({ useProjetoRentabilidade: () => consulta.valor }));
vi.mock("@/hooks/useMoneyMask", () => ({ useMoneyMask: () => (v: number) => `R$ ${v}` }));

import { CustoDoProjeto } from "./CustoDoProjeto";

const data = {
  custo_mao_de_obra: 40000,
  horas_consumidas: 412,
  despesas_diretas: 18000,
  receitas_total: 120000,
  margem_bruta_pct: 51.7,
};

beforeEach(() => {
  consulta.valor = { data };
});

describe("CustoDoProjeto", () => {
  it("soma equipe e despesas e compara com a meta da proposta", () => {
    render(<CustoDoProjeto projetoId="p1" meta={30} />);
    expect(screen.getByText("412h nas disciplinas")).toBeInTheDocument();
    expect(screen.getByText("R$ 58000")).toBeInTheDocument();
    expect(screen.getByText("51,7%")).toBeInTheDocument();
    expect(screen.getByText("Meta líquida da proposta: 30,0%")).toBeInTheDocument();
  });

  it("sem receita não inventa margem, sem horas mostra zero e sem meta não cita meta", () => {
    consulta.valor = { data: { ...data, receitas_total: 0, horas_consumidas: 0 } };
    render(<CustoDoProjeto projetoId="p1" meta={null} />);
    expect(screen.getByText("Sem receita")).toBeInTheDocument();
    expect(screen.getByText("0h nas disciplinas")).toBeInTheDocument();
    expect(screen.queryByText(/Meta líquida/)).not.toBeInTheDocument();
  });

  it("carregando mostra a forma; erro avisa em vez de mostrar custo zero", () => {
    consulta.valor = { isPending: true };
    const { rerender } = render(<CustoDoProjeto projetoId="p1" meta={null} />);
    expect(screen.getByRole("status")).toHaveTextContent("Calculando o custo do projeto");
    consulta.valor = { isError: true };
    rerender(<CustoDoProjeto projetoId="p1" meta={null} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível calcular o custo agora.");
  });
});
