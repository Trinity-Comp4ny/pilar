import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ObraResumoExecutivo } from "./ObraResumoExecutivo";

const custos = new Map([
  ["o1", { previsto: 10000, realizado: 6000 }],
  ["ritmo", { previsto: 10000, realizado: 5200 }],
  ["atras", { previsto: 10000, realizado: 2000 }],
]);
vi.mock("@/pages/obras/hooks/useResumoCustoObras", () => ({ useResumoCustoObras: () => ({ data: custos }) }));

const custo = vi.hoisted(() => ({ atual: {} as { data?: unknown; isError: boolean }, obra: vi.fn() }));
vi.mock("@/pages/obras/hooks/useCustoPorServico", () => ({
  useCustoPorServico: (id?: string) => {
    custo.obra(id);
    return custo.atual;
  },
}));
const projetar = (projetado: number, desvio: number, extrapolada = true) => {
  custo.atual = { data: { projecao: { projetado, desvio, extrapolada } }, isError: false };
};

const tarefas = [{ status: "concluida" }, { status: "a_fazer" }];

describe("ObraResumoExecutivo", () => {
  beforeEach(() => projetar(12000, 2000));

  it("mostra avanço, gasto e o custo final projetado", () => {
    render(<ObraResumoExecutivo obraId="o1" fimPrevisto={null} tarefas={tarefas} comCusto />);
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByText("60%")).toBeInTheDocument();
    expect(screen.getByText("Gastou 10 pontos à frente do físico.")).toBeInTheDocument();
    expect(screen.getByText(/1 de 2 tarefas concluídas/)).toBeInTheDocument();
    expect(screen.getByTestId("custo-projetado")).toHaveTextContent("12.000");
    expect(screen.getByText(/acima do orçado/)).toBeInTheDocument();
    expect(screen.getByText("Sem data de fim")).toBeInTheDocument();
  });

  it("diz quando o gasto está no ritmo ou atrás da obra", () => {
    const { rerender } = render(<ObraResumoExecutivo obraId="ritmo" fimPrevisto={null} tarefas={tarefas} comCusto />);
    expect(screen.getByText("Gasto no ritmo da obra.")).toBeInTheDocument();
    rerender(<ObraResumoExecutivo obraId="atras" fimPrevisto={null} tarefas={tarefas} comCusto />);
    expect(screen.getByText("Gasto 30 pontos atrás do físico.")).toBeInTheDocument();
  });

  it("sem acesso ao financeiro não mostra os blocos de custo", () => {
    render(<ObraResumoExecutivo obraId="o1" fimPrevisto="2020-01-01" tarefas={tarefas} comCusto={false} />);
    expect(screen.queryByText("Custo final projetado")).not.toBeInTheDocument();
    expect(screen.queryByText("Gasto do orçamento")).not.toBeInTheDocument();
    expect(screen.getByText(/de atraso/)).toBeInTheDocument();
    expect(custo.obra).toHaveBeenLastCalledWith(undefined);
  });

  it.each([
    [10000, 0, false, "Sem ritmo para projetar: igual ao orçado"],
    [9000, -1000, true, "abaixo do orçado"],
    [10000, 0, true, "No orçado"],
  ])("explica a projeção de %s com desvio %s", (projetado, desvio, extrapolada, texto) => {
    projetar(projetado, desvio, extrapolada);
    render(<ObraResumoExecutivo obraId="o1" fimPrevisto={null} tarefas={tarefas} comCusto />);
    expect(screen.getByText(new RegExp(texto))).toBeInTheDocument();
  });

  it("carregando ou com falha não diz que falta orçamento", () => {
    custo.atual = { isError: false };
    const { rerender } = render(<ObraResumoExecutivo obraId="o1" fimPrevisto={null} tarefas={tarefas} comCusto />);
    expect(screen.queryByText("Sem orçamento definido")).not.toBeInTheDocument();
    custo.atual = { isError: true };
    rerender(<ObraResumoExecutivo obraId="o1" fimPrevisto={null} tarefas={[...tarefas]} comCusto />);
    expect(screen.getByText("Não foi possível calcular")).toBeInTheDocument();
  });

  it("obra sem orçamento avisa em vez de projetar", () => {
    custo.atual = { data: { projecao: null }, isError: false };
    render(<ObraResumoExecutivo obraId="outra" fimPrevisto={null} tarefas={tarefas} comCusto />);
    expect(screen.getByText("Sem orçamento definido")).toBeInTheDocument();
    expect(screen.queryByText("Gasto do orçamento")).not.toBeInTheDocument();
  });
});
