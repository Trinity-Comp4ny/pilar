import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sb } from "../testing/supabaseMock";
import { CaixaPrevistoCard } from "./CaixaPrevistoCard";
import { PedeAcaoCard, quandoVence } from "./PedeAcaoCard";

/** Previsão de caixa e pendências da Visão Geral (SPEC 181). */

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("../testing/supabaseMock")).sb.client,
}));

const montar = (ui: ReactNode) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
  return userEvent.setup();
};
const caixa = (extra: object = {}) => ({
  saldo_hoje: 1000,
  contas: 1,
  semanas: [{ inicio: "2026-12-14", fim: "2026-12-20", entra: 2000, sai: 950, saldo: 2050 }],
  menor: { dia: "2026-12-17", saldo: -50 },
  receber_vencido: { qtd: 1, valor: 400 },
  pagar_vencido: { qtd: 0, valor: 0 },
  ...extra,
});
const titulo = (extra: object = {}) => ({
  id: "t1",
  tipo: "receita",
  descricao: "Parcela 2",
  contraparte_nome: "Construtora Horizonte",
  projeto_nome: "Edifício Horizonte",
  valor: 80000,
  data_vencimento: "2020-01-10",
  ...extra,
});

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
beforeEach(() => sb.reset());

describe("CaixaPrevistoCard", () => {
  it("mostra o saldo, o pior dia e o que ficou fora da conta", async () => {
    sb.rpcResultado("caixa_previsto", { data: caixa() });
    montar(<CaixaPrevistoCard />);
    expect(await screen.findByText("Menor saldo previsto")).toBeInTheDocument();
    expect(screen.getByText("em 17/12/2026")).toBeInTheDocument();
    expect(screen.getByText(/Fora da conta: R\$\s400,00/)).toBeInTheDocument();
    expect(screen.getByText(/Semana de 14\/12\/2026: entra/)).toBeInTheDocument();
  });

  it("no celular ficam os números, sem o gráfico", async () => {
    const largura = window.innerWidth;
    window.innerWidth = 390;
    try {
      sb.rpcResultado("caixa_previsto", { data: caixa() });
      montar(<CaixaPrevistoCard />);
      expect(await screen.findByText("A receber vencido")).toBeInTheDocument();
      expect(screen.getByText("1 lançamento, fora da previsão")).toBeInTheDocument();
      expect(screen.queryByText("Saldo no fim da semana")).not.toBeInTheDocument();
    } finally {
      window.innerWidth = largura;
    }
  });

  it("sem conta cadastrada, não inventa saldo zero", async () => {
    sb.rpcResultado("caixa_previsto", { data: caixa({ contas: 0, receber_vencido: { qtd: 0, valor: 0 } }) });
    const ir = vi.fn();
    const user = montar(<CaixaPrevistoCard onIrParaCarteira={ir} />);
    await user.click(await screen.findByRole("button", { name: "Cadastrar conta" }));
    expect(ir).toHaveBeenCalled();
    expect(screen.queryByText("Saldo hoje")).not.toBeInTheDocument();
  });

  it("falha oferece tentar de novo", async () => {
    sb.rpcResultado("caixa_previsto", { error: { message: "x" } });
    const user = montar(<CaixaPrevistoCard />);
    await user.click(await screen.findByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText(/Não foi possível calcular/)).toBeInTheDocument();
  });
});

describe("PedeAcaoCard", () => {
  it("diz quando vence", () => {
    const hoje = new Date(2026, 11, 14, 15);
    const q = (data_vencimento: string, tipo: "receita" | "despesa" = "despesa") =>
      quandoVence({ tipo, data_vencimento }, hoje);
    expect(q("2026-12-13")).toBe("Venceu há 1 dia");
    expect(q("2026-12-09")).toBe("Venceu há 5 dias");
    expect(q("2026-12-14")).toBe("A pagar hoje");
    expect(q("2026-12-15", "receita")).toBe("A receber amanhã");
    expect(q("2026-12-18")).toBe("A pagar em 4 dias");
  });

  it("lista vencidos, extrato e o que sobrou, cada um com seu destino", async () => {
    sb.resultado("lancamentos.select", {
      data: [
        titulo(),
        titulo({ id: "t2", tipo: "despesa", contraparte_nome: null, projeto_nome: null, descricao: "Aluguel" }),
      ],
      count: 5,
    });
    sb.resultado("extrato_movimentos.select", { count: 2 });
    const abrir = vi.fn();
    const aba = vi.fn();
    const user = montar(<PedeAcaoCard onAbrirLancamento={abrir} onNavigateTab={aba} />);
    await user.click(await screen.findByRole("button", { name: /Construtora Horizonte/ }));
    expect(abrir).toHaveBeenCalledWith("t1");
    expect(screen.getByRole("button", { name: /Aluguel/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /2 movimentações do extrato/ }));
    expect(aba).toHaveBeenCalledWith("conciliacao");
    await user.click(screen.getByRole("button", { name: "Mais 3 em Lançamentos" }));
    expect(aba).toHaveBeenLastCalledWith("lancamentos");
  });

  it("comprovante do cliente vem primeiro e a parcela dele não se repete", async () => {
    sb.resultado("lancamentos.select", { data: [titulo()], count: 1 });
    sb.resultado("pagamentos_informados.select", {
      data: [
        {
          id: "i1",
          receita_id: "t1",
          informado_por_nome: "Marina Prado",
          receitas: { descricao: "Parcela 2", valor: 80000, projetos: { nome: "Edifício Horizonte" } },
        },
      ],
    });
    const abrir = vi.fn();
    const user = montar(<PedeAcaoCard onAbrirLancamento={abrir} />);
    await user.click(await screen.findByRole("button", { name: /Marina Prado/ }));
    expect(abrir).toHaveBeenCalledWith("t1");
    expect(screen.queryByRole("button", { name: /Construtora Horizonte/ })).not.toBeInTheDocument();
  });

  it("nada pendente diz isso; falha não se passa por vazio", async () => {
    sb.resultado("lancamentos.select", { data: [], count: 0 });
    montar(<PedeAcaoCard onAbrirLancamento={vi.fn()} />);
    expect(await screen.findByText(/Nada vencido/)).toBeInTheDocument();
    sb.resultado("lancamentos.select", { error: { message: "x" } });
    const user = montar(<PedeAcaoCard onAbrirLancamento={vi.fn()} />);
    await user.click(await screen.findByRole("button", { name: "Tentar de novo" }));
  });
});
