import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { CustosIa as Custos, Requisicao } from "./custos";

// Custos de IA no ultra admin: KPIs, margem negativa e as três visões (por empresa, por agente
// e últimas chamadas). O painel de entrada tem teste próprio (Painel.test.tsx).

const h = vi.hoisted(() => ({
  custos: undefined as Custos | undefined,
  requisicoes: [] as Requisicao[],
  carregando: false,
  erroCustos: null as Error | null,
}));
vi.mock("./custos", async (orig) => ({
  ...(await orig<typeof import("./custos")>()),
  useCustosIa: () => ({ data: h.custos, isLoading: h.carregando, error: h.erroCustos }),
  useUltimasRequisicoes: () => ({ data: h.requisicoes, isLoading: false, error: null }),
}));
vi.mock("@/components/PilarPage", () => ({
  PilarPage: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <main>
      <h1>{title}</h1>
      {children}
    </main>
  ),
}));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

import { TooltipProvider } from "@/components/ui/tooltip";
import CustosIa from "./CustosIa";

const custos = (over: Partial<Custos["totais"]> = {}): Custos => ({
  porEmpresa: [
    {
      empresaId: "e1",
      empresaNome: "Alfa",
      planoNome: "Pro",
      chamadas: 10,
      tokensTotal: 5000,
      custo: 12,
      receita: 400,
      margem: 388,
      tokensHoje: 90000,
      mediaAnteriorGasto: 3000,
      anomaliaGasto: true,
    },
    {
      empresaId: "e2",
      empresaNome: "Beta",
      planoNome: null,
      chamadas: 0,
      tokensTotal: 0,
      custo: 30,
      receita: null,
      margem: null,
      tokensHoje: 0,
      mediaAnteriorGasto: 0,
      anomaliaGasto: false,
    },
    {
      empresaId: "e3",
      empresaNome: "Gama",
      planoNome: "Starter",
      chamadas: 2,
      tokensTotal: 10,
      custo: 300,
      receita: 200,
      margem: -100,
      tokensHoje: 0,
      mediaAnteriorGasto: 0,
      anomaliaGasto: false,
    },
  ],
  porAgente: [{ agentKey: "agente-desconhecido", chamadas: 12, tokensTotal: 5010, custo: 342 }],
  totais: { custo: 342, receita: 600, chamadas: 12, tokens: 5010, anomalias: 1, ...over },
});

function Local() {
  const l = useLocation();
  return <p data-testid="local">{l.pathname + l.search}</p>;
}

function montar(el: React.ReactNode) {
  // O app monta o TooltipProvider na raiz.
  render(
    <TooltipProvider>
      <MemoryRouter>
        <Routes>
          <Route path="/" element={el} />
          <Route path="*" element={<Local />} />
        </Routes>
      </MemoryRouter>
    </TooltipProvider>
  );
}

beforeEach(() => {
  h.carregando = false;
  h.erroCustos = null;
  h.requisicoes = [];
  h.custos = undefined;
});

describe("CustosIa", () => {
  it("sem dados mostra o vazio e KPIs zerados", () => {
    montar(<CustosIa />);
    expect(screen.getByText("Nenhuma chamada de IA neste mês.")).toBeInTheDocument();
  });

  it("por empresa: anomalia, 'Não paga', margem negativa e '-' sem chamadas", () => {
    h.custos = custos();
    montar(<CustosIa />);
    const tabela = screen.getByRole("table");
    expect(within(tabela).getByText("Gasto alto hoje")).toBeInTheDocument();
    expect(within(tabela).getByText("Não paga")).toBeInTheDocument();
    expect(within(tabela).getByText(/-R\$\s?100,00|R\$\s?-100,00/)).toBeInTheDocument();
    expect(screen.getByText("1 com gasto alto hoje")).toBeInTheDocument();
    expect(screen.getByText(/R\$\s?28,50 por chamada/)).toBeInTheDocument();
  });

  it("clicar na empresa abre o detalhe", async () => {
    const user = userEvent.setup();
    h.custos = custos();
    montar(<CustosIa />);
    await user.click(within(screen.getByRole("table")).getByText("Beta"));
    expect(screen.getByTestId("local")).toHaveTextContent("/ultra-admin/empresas/e2");
  });

  it("por agente e últimas chamadas", async () => {
    const user = userEvent.setup();
    h.custos = custos();
    h.requisicoes = [
      {
        id: "r1",
        quando: new Date().toISOString(),
        empresaId: "e1",
        empresaNome: "Alfa",
        agentKey: "chat",
        model: null,
        tokensInput: 100,
        tokensOutput: 20,
        custo: 0.003,
      },
    ];
    montar(<CustosIa />);
    await user.click(screen.getByRole("button", { name: "Por agente" }));
    expect(within(screen.getByRole("table")).getByText("agente-desconhecido")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Últimas chamadas" }));
    const tabela = screen.getByRole("table");
    expect(within(tabela).getByText("100 · 20")).toBeInTheDocument();
    expect(within(tabela).getByText("R$ 0,0030")).toBeInTheDocument();
    expect(within(tabela).getByText("-")).toBeInTheDocument();
    await user.click(within(tabela).getByText("Alfa"));
    expect(screen.getByTestId("local")).toHaveTextContent("/ultra-admin/empresas/e1");
  });

  it("erro no uso mostra a mensagem", () => {
    h.erroCustos = new Error("x");
    montar(<CustosIa />);
    expect(screen.getByText("Não foi possível carregar o uso por empresa")).toBeInTheDocument();
  });
});
