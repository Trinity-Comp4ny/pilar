import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";

const estado = vi.hoisted(() => ({ consulta: {} as Record<string, unknown>, financeiro: true }));
vi.mock("../hooks/useFunil", () => ({ useFunil: () => estado.consulta }));
vi.mock("../hooks/useLeadEtapas", () => ({
  useLeadEtapas: () => ({
    data: [
      { id: "e2", nome: "Ganho", ordem: 2 },
      { id: "e1", nome: "Novo", ordem: 1 },
    ],
  }),
}));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: () => estado.financeiro }) }));
vi.mock("@/hooks/useMoneyMask", () => ({ useMoneyMask: () => (v: number) => `R$ ${v}` }));
const baixarCsv = vi.hoisted(() => vi.fn());
vi.mock("@/lib/planilha", async (orig) => ({ ...(await orig<typeof import("@/lib/planilha")>()), baixarCsv }));

import { conversao, montarFunil, type LeadDoFunil } from "../lib/funil";
import RelatorioFunil from "./RelatorioFunil";

const lead = (p: Partial<LeadDoFunil>): LeadDoFunil => ({
  status: "Novo",
  etapa_id: null,
  origem: null,
  motivo_perda: null,
  valor_estimado: null,
  ...p,
});
const leads = [
  lead({ etapa_id: "e1", origem: "Site", valor_estimado: 1000 }),
  lead({ status: "Ganho", etapa_id: "e2", origem: "Site", valor_estimado: 5000 }),
  lead({ status: "Perdido", origem: "Indicação", motivo_perda: "Preço" }),
  lead({ status: "Perdido", origem: "Indicação", motivo_perda: "preço " }),
  lead({ status: "Perdido", etapa_id: "apagada" }),
];

beforeEach(() => {
  baixarCsv.mockClear();
  estado.financeiro = true;
  estado.consulta = { data: leads, isPending: false, isError: false, error: null };
});

describe("montarFunil", () => {
  it("por etapa segue a ordem do quadro; etapa que não existe mais usa o status", () => {
    const { linhas, total } = montarFunil(leads, "etapa", [
      { id: "e2", nome: "Ganho", ordem: 2 },
      { id: "e1", nome: "Novo", ordem: 1 },
    ]);
    expect(linhas.map((l) => [l.rotulo, l.leads])).toEqual([
      ["Novo", 1],
      ["Ganho", 1],
      ["Perdido", 3],
    ]);
    expect(total).toEqual({ leads: 5, ganhos: 1, perdidos: 3, valor: 6000 });
  });

  it("por motivo conta só os perdidos e junta a mesma palavra escrita diferente", () => {
    expect(montarFunil(leads, "motivo", []).linhas.map((l) => [l.rotulo, l.leads])).toEqual([
      ["Preço", 2],
      ["Sem motivo informado", 1],
    ]);
  });

  it("por origem, a maior vem primeiro, e lead aberto não pesa na conversão", () => {
    const { linhas } = montarFunil(leads, "origem", []);
    expect(linhas.map((l) => l.rotulo)).toEqual(["Indicação", "Site", "Sem origem"]);
    expect(conversao(linhas[1])).toBe(100);
    expect(conversao({ ganhos: 0, perdidos: 0 })).toBeNull();
    expect(montarFunil([lead({ status: null })], "etapa", []).linhas[0].rotulo).toBe("Sem etapa");
  });
});

describe("RelatorioFunil", () => {
  it("mostra a conversão do período e a de cada origem", () => {
    render(<RelatorioFunil />);
    expect(screen.getByText("25%")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Origem" }));
    const site = screen.getByText("Site").closest("tr") as HTMLElement;
    expect(within(site).getByText("100%")).toBeInTheDocument();
    expect(within(site).getByText("R$ 6000")).toBeInTheDocument();
  });

  it("sem financeiro o valor não aparece nem no arquivo", () => {
    estado.financeiro = false;
    render(<RelatorioFunil />);
    expect(screen.queryByText("Valor estimado")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Motivo da perda" }));
    fireEvent.click(screen.getByRole("button", { name: "Exportar CSV" }));
    expect(baixarCsv.mock.calls[0][0]).toBe("funil-por-motivo.csv");
    expect(baixarCsv.mock.calls[0][1]).not.toContain("Valor estimado");
  });

  it("exporta com valor para quem vê o financeiro", () => {
    render(<RelatorioFunil />);
    fireEvent.click(screen.getByRole("button", { name: "Exportar CSV" }));
    expect(baixarCsv.mock.calls[0][1]).toContain("1000,00");
  });

  it("carregando, período sem lead e falha", () => {
    estado.consulta = { isPending: true };
    const a = render(<RelatorioFunil />);
    expect(screen.getByRole("status")).toHaveTextContent("Somando os leads");
    a.unmount();
    estado.consulta = { data: [], isPending: false, isError: false };
    const b = render(<RelatorioFunil />);
    expect(screen.getByText("Nenhum lead chegou neste período")).toBeInTheDocument();
    b.unmount();
    estado.consulta = { data: undefined, isPending: false, isError: true, error: new Error("x") };
    render(<RelatorioFunil />);
    expect(screen.queryByText("Nenhum lead chegou neste período")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Exportar CSV" })).toBeDisabled();
  });
});
