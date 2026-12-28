import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const estado = vi.hoisted(() => ({
  obras: {} as Record<string, unknown>,
  custos: {} as Record<string, unknown>,
  negadas: [] as string[],
  lerCustos: vi.fn(),
}));
vi.mock("../hooks/useObras", () => ({ useObras: () => estado.obras }));
vi.mock("../hooks/useResumoCustoObras", () => ({
  useResumoCustoObras: () => {
    estado.lerCustos();
    return estado.custos;
  },
}));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ can: (f: string) => !estado.negadas.includes(f) }),
}));
vi.mock("@/hooks/useMoneyMask", () => ({ useMoneyMask: () => (v: number) => `R$ ${v}` }));
const baixarCsv = vi.hoisted(() => vi.fn());
vi.mock("@/lib/planilha", async (orig) => ({ ...(await orig<typeof import("@/lib/planilha")>()), baixarCsv }));

import RelatorioObras from "./RelatorioObras";

const dia = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const obras = [
  { id: "o1", nome: "Casa Alfa", status: "em_andamento", avanco: 60, data_fim_prevista: dia(40) },
  { id: "o2", nome: "Casa Beta", status: "em_andamento", avanco: 20, data_fim_prevista: dia(-5) },
  { id: "o3", nome: "Casa Gama", status: "concluida", avanco: 100, data_fim_prevista: dia(-90) },
  { id: "o4", nome: "Casa Delta", status: "planejada", avanco: 0, data_fim_prevista: null },
];

const montar = () =>
  render(
    <MemoryRouter initialEntries={["/r"]}>
      <Routes>
        <Route path="/r" element={<RelatorioObras />} />
        <Route path="/obras/:id" element={<p>obra aberta</p>} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  vi.clearAllMocks();
  estado.negadas = [];
  estado.obras = { data: obras, isPending: false, error: null };
  estado.custos = {
    data: new Map([
      ["o1", { previsto: 100000, realizado: 50000 }],
      ["o2", { previsto: 100000, realizado: 90000 }],
    ]),
    isPending: false,
    error: null,
  };
});

describe("RelatorioObras", () => {
  it("resume as obras em andamento e conta como atrasada só a que não terminou", () => {
    montar();
    expect(screen.getByText("de 4 no total")).toBeInTheDocument();
    expect(screen.getAllByText("40%").length).toBeGreaterThan(0);
    expect(screen.getByText(/\d+ dias de atraso/)).toBeInTheDocument();
    expect(screen.getByText("R$ 140000")).toBeInTheDocument();
    expect(screen.getByText("90%")).toHaveClass("text-danger-strong");
    expect(screen.getByText("Sem data")).toBeInTheDocument();
  });

  it("quem não vê a conta da obra recebe o relatório sem dinheiro, e a consulta nem sai", () => {
    estado.negadas = ["obras_conta"];
    montar();
    expect(screen.queryByText("Gasto")).not.toBeInTheDocument();
    expect(estado.lerCustos).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Exportar CSV" }));
    expect(baixarCsv.mock.calls[0][1]).not.toContain("Orçado");
  });

  it("exporta com custo e abre a obra pela linha", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Exportar CSV" }));
    const [nome, texto] = baixarCsv.mock.calls[0];
    expect(nome).toBe("avanco-das-obras.csv");
    expect(texto).toContain("Casa Beta");
    expect(texto).toContain("90000,00");
    fireEvent.click(screen.getByText("Casa Alfa"));
    expect(screen.getByText("obra aberta")).toBeInTheDocument();
  });

  it("carregando, vazio e erro", () => {
    estado.obras = { data: undefined, isPending: true, error: null };
    const { unmount } = montar();
    expect(screen.getByRole("status")).toHaveTextContent("Lendo as obras");
    unmount();
    estado.obras = { data: [], isPending: false, error: null };
    const vazio = montar();
    expect(screen.getByText("Nenhuma obra ainda")).toBeInTheDocument();
    vazio.unmount();
    estado.obras = { data: undefined, isPending: false, error: new Error("x") };
    montar();
    expect(screen.getByRole("button", { name: "Exportar CSV" })).toBeDisabled();
  });
});
