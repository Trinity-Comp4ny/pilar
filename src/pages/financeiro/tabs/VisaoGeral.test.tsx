import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { sb } from "../testing/supabaseMock";
import { FinanceFilterProvider, type Visualizacao } from "../contexts/FinanceFilterContext";

// Visão geral do Financeiro: KPIs (lucro e margem primeiro), gráfico de fluxo
// (no período, previsão e margem), pendências, rosca por categoria com detalhe, vencimentos,
// projetos, contas, clientes e lançamentos recentes. Estados de carregamento, erro e vazio.

const financeState: {
  data: unknown;
  isLoading: boolean;
  isError: boolean;
  isPlaceholderData: boolean;
  isFetching: boolean;
  dataUpdatedAt: number;
  refetch: ReturnType<typeof vi.fn>;
} = {
  data: undefined,
  isLoading: false,
  isError: false,
  isPlaceholderData: false,
  isFetching: false,
  dataUpdatedAt: 0,
  refetch: vi.fn(),
};
const useFinanceData = vi.fn((_from?: Date, _to?: Date) => financeState);

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("../testing/supabaseMock")).sb.client,
}));
vi.mock("@/pages/financeiro/hooks/useFinanceData", () => ({
  useFinanceData: (f?: Date, t?: Date) => useFinanceData(f, t),
}));
vi.mock("../components/PedeAcaoCard", () => ({
  PedeAcaoCard: ({ onAbrirLancamento }: { onAbrirLancamento: (id: string) => void }) => (
    <button onClick={() => onAbrirLancamento("l9")}>Título vencido</button>
  ),
}));
// ResponsiveContainer mede o pai (0x0 no jsdom): dá tamanho fixo ao gráfico.
vi.mock("recharts", async (orig) => {
  const real = await orig<typeof import("recharts")>();
  return {
    ...real,
    ResponsiveContainer: ({ children }: { children: ReactNode }) =>
      isValidElement(children)
        ? cloneElement(children as ReactElement<Record<string, unknown>>, { width: 600, height: 300 })
        : null,
  };
});

import VisaoGeral from "./VisaoGeral";

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const dadosCheios = {
  stats: {
    receitasTotal: 100000,
    receitasMes: 12,
    despesasTotal: 60000,
    despesasMes: -5,
    saldo: 40000,
    aReceber: { total: 15000, count: 3 },
    aPagar: { total: 8000, count: 2 },
  },
  chartData: [
    { mes: "Set", receitas: 40000, despesas: 50000 },
    { mes: "Out", receitas: 60000, despesas: 10000 },
  ],
  chartDataDiario: [
    { dia: "01/10", receitas: 1000, despesas: 500 },
    { dia: "02/10", receitas: 0, despesas: 200 },
  ],
  categoriaData: [
    { name: "Projetos", value: 70000, color: "#0a0", count: 4 },
    { name: "Consultoria", value: 30000, color: "#0b0", count: 1 },
  ],
  despesasCategoriaData: [{ name: "Pessoal", value: 60000, color: "#a00", count: 6 }],
};

const visao = {
  vencido: { receber: 5000, pagar: 0 },
  vencimentos: [
    { faixa: "vencido", receber: 5000, pagar: 0 },
    { faixa: "ate_7", receber: 1000, pagar: 700 },
  ],
  projetos: [
    { id: "p1", nome: "Edifício Aurora", receitas: 1000, despesas: 400 },
    { id: "p2", nome: "Escola Horizonte", receitas: 0, despesas: 300 },
  ],
  projetos_total: 7,
  clientes: Array.from({ length: 6 }, (_, i) => ({ id: `c${i}`, nome: `Cliente ${i}`, valor: 100 })),
  contas: [
    { id: "a", nome: "Principal", saldo: 750 },
    { id: "b", nome: "Reserva", saldo: 250 },
  ],
};

const Busca = () => <output data-testid="busca">{useLocation().search}</output>;

function setup(
  props: { onNavigateTab?: (t: string) => void; onNovoLancamento?: () => void } = {},
  viz: Visualizacao = "mes"
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const filtro = {
    dateFrom: new Date(2026, 9, 1),
    setDateFrom: vi.fn(),
    dateTo: new Date(2026, 9, 31),
    setDateTo: vi.fn(),
    visualizacao: viz,
    setVisualizacao: vi.fn(),
  };
  render(
    <QueryClientProvider client={client}>
      <FinanceFilterProvider value={filtro}>
        <MemoryRouter>
          <VisaoGeral {...props} />
          <Busca />
        </MemoryRouter>
      </FinanceFilterProvider>
    </QueryClientProvider>
  );
  return filtro;
}

beforeEach(() => {
  vi.clearAllMocks();
  sb.reset();
  sb.rpcResultado("financeiro_visao", { data: visao });
  Object.assign(financeState, {
    data: dadosCheios,
    isLoading: false,
    isError: false,
    isPlaceholderData: false,
    isFetching: false,
    dataUpdatedAt: Date.now(),
    refetch: vi.fn(),
  });
  sb.resultado("lancamentos.select", {
    data: [
      { id: "l1", tipo: "despesa", descricao: "Cimento", valor: "150", data_vencimento: "2026-10-04", status: "Pago" },
      {
        id: "l2",
        tipo: "receita",
        descricao: "Sinal projeto",
        valor: 2000,
        data_vencimento: "2026-10-02",
        status: "Pago",
      },
      {
        id: "l3",
        tipo: "transferencia",
        descricao: "Entre contas",
        valor: null,
        data_vencimento: "2026-10-01",
        status: "Pago",
      },
    ],
    error: null,
  });
});

describe("VisaoGeral", () => {
  it("passa o período do filtro para os dados", () => {
    const filtro = setup();
    expect(useFinanceData).toHaveBeenCalledWith(filtro.dateFrom, filtro.dateTo);
  });

  it("carregando mostra o esqueleto, sem KPIs", () => {
    financeState.isLoading = true;
    setup();
    expect(screen.queryByText("Lucro líquido")).not.toBeInTheDocument();
  });

  it("trocando de período, o número anterior fica esmaecido e marcado como ocupado", () => {
    financeState.isPlaceholderData = true;
    setup();
    const ocupado = document.querySelector('[aria-busy="true"]');
    expect(ocupado).toHaveClass("opacity-50");
    expect(ocupado).toHaveTextContent("Lucro líquido");
  });

  it("erro mostra o estado de erro e tenta de novo", () => {
    financeState.isError = true;
    setup();
    expect(screen.getByText("Não foi possível carregar os dados financeiros")).toBeInTheDocument();
    expect(screen.queryByText("Lucro líquido")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(financeState.refetch).toHaveBeenCalled();
  });

  it("KPIs com lucro, margem e pendências", () => {
    setup();
    expect(screen.getByText("Lucro líquido")).toBeInTheDocument();
    expect(screen.getByText("Margem de 40,0%")).toBeInTheDocument();
    expect(screen.getByText("3 lançamento(s) pendente(s)")).toBeInTheDocument();
    expect(screen.getByText("2 lançamento(s) pendente(s)")).toBeInTheDocument();
    expect(screen.getAllByText(/R\$\s?40\.000,00/).length).toBeGreaterThan(0);
  });

  it("sem dados: zera KPIs, margem 0 e mostra os vazios", async () => {
    financeState.data = undefined;
    sb.resultado("lancamentos.select", { data: [], error: null });
    setup({ onNovoLancamento: vi.fn() });
    expect(screen.getByText("Margem de 0%")).toBeInTheDocument();
    expect(screen.getAllByText("Sem registros no período")).toHaveLength(3);
    expect(await screen.findByText("Nenhum lançamento ainda")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Ver detalhes/ })).not.toBeInTheDocument();
  });

  it("nenhum lançamento: oferece criar o primeiro", async () => {
    sb.resultado("lancamentos.select", { data: [], error: null });
    const onNovoLancamento = vi.fn();
    setup({ onNovoLancamento });
    fireEvent.click(await screen.findByRole("button", { name: "Novo lançamento" }));
    expect(onNovoLancamento).toHaveBeenCalled();
  });

  it("lucro negativo continua mostrando a margem negativa", () => {
    financeState.data = { ...dadosCheios, stats: { ...dadosCheios.stats, saldo: -20000 } };
    setup();
    expect(screen.getByText("Margem de -20,0%")).toBeInTheDocument();
  });

  it("indicadores vêm antes do fluxo e das pendências", () => {
    setup();
    const kpi = screen.getByText("Lucro líquido");
    for (const depois of [screen.getByText("Fluxo financeiro"), screen.getByText("Título vencido")])
      expect(kpi.compareDocumentPosition(depois) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("A receber mostra o que venceu; A pagar sem atraso mostra a quantidade", async () => {
    setup();
    expect(await screen.findByText(/R\$\s?5\.000,00 vencidos/)).toBeInTheDocument();
    expect(screen.getByText("2 lançamento(s) pendente(s)")).toBeInTheDocument();
  });

  it("fluxo por mês, e por dia quando pedido", () => {
    setup();
    expect(screen.getByText("Receitas e despesas de cada mês, pagas e em aberto")).toBeInTheDocument();
    expect(screen.getByText(/^Out: Receitas R\$\s?60\.000,00.*Resultado R\$\s?50\.000,00$/)).toBeInTheDocument();
  });

  it("um mês só abre os dias em vez de uma coluna sozinha", () => {
    financeState.data = { ...dadosCheios, chartData: dadosCheios.chartData.slice(1) };
    setup();
    expect(screen.getByText("Receitas e despesas de cada dia, pagas e em aberto")).toBeInTheDocument();
    expect(screen.getByText(/^01\/10: Receitas/)).toBeInTheDocument();
    // A linha soma o período até o dia: 500 menos 200.
    expect(screen.getByText(/^02\/10:.*Resultado acumulado R\$\s?300,00$/)).toBeInTheDocument();
  });

  it("margem mostra o período, o melhor e o pior mês", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Margem" }));
    expect(screen.getByText("Melhor mês").parentElement).toHaveTextContent("83,3%Out");
    expect(screen.getByText("Pior mês").parentElement).toHaveTextContent("-25,0%Set");
    expect(screen.getByText("Margem do período").parentElement).toHaveTextContent("40,0%");
  });

  it("previsão sem conta cadastrada leva à carteira", async () => {
    sb.rpcResultado("caixa_previsto", {
      data: { contas: 0, semanas: [], menor: {}, receber_vencido: { qtd: 0, valor: 0 } },
    });
    const onNavigateTab = vi.fn();
    setup({ onNavigateTab });
    fireEvent.click(screen.getByRole("button", { name: "Previsão" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cadastrar conta" }));
    expect(onNavigateTab).toHaveBeenCalledWith("carteira");
  });

  it("vencimentos, projetos, contas e clientes", async () => {
    setup();
    expect(await screen.findByText("Em 7 dias")).toBeInTheDocument();
    expect(screen.getByText(/Os 2 de maior movimento, de 7/)).toBeInTheDocument();
    expect(screen.getByText("Edifício Aurora").closest("li")).toHaveTextContent(/margem 60%.*600,00/);
    // Sem receita não há margem, só o prejuízo.
    expect(screen.getByText("Escola Horizonte").closest("li")).not.toHaveTextContent("margem");
    expect(screen.getByText("Principal").closest("li")).toHaveTextContent("75%");
    expect(screen.getByText("Outros 2 clientes").closest("li")).toHaveTextContent("33%");
  });

  it("conta no negativo aparece com o valor, sem porcentagem", async () => {
    sb.rpcResultado("financeiro_visao", {
      data: { ...visao, contas: [...visao.contas, { id: "c", nome: "Garantida", saldo: -100 }] },
    });
    setup();
    expect((await screen.findByText("Garantida")).closest("li")).toHaveTextContent(/-R\$\s?100,00/);
    expect(screen.getByText("Principal").closest("li")).not.toHaveTextContent("%");
  });

  it("falha dos painéis não derruba os indicadores e permite tentar de novo", async () => {
    sb.rpcResultado("financeiro_visao", { error: { message: "x" } });
    setup();
    await screen.findByText(/Não foi possível carregar vencimentos/);
    expect(screen.getByText("Lucro líquido")).toBeInTheDocument();
    sb.rpcResultado("financeiro_visao", { data: visao });
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Em 7 dias")).toBeInTheDocument();
  });

  it("rosca mostra a porcentagem sem hover, destaca ao apontar e o detalhe abre a tabela", () => {
    setup();
    const linha = within(screen.getByRole("list", { name: "Receitas por categoria" })).getByRole("button", {
      name: /Projetos/,
    });
    expect(linha).toHaveTextContent(/70%R\$\s?70\.000,00/);
    expect(screen.getAllByText("70%")).toHaveLength(1);
    fireEvent.mouseEnter(linha);
    expect(screen.getAllByText("70%")).toHaveLength(2);
    fireEvent.mouseLeave(linha);
    expect(screen.getAllByText("70%")).toHaveLength(1);
    fireEvent.click(screen.getAllByRole("button", { name: /Ver detalhes/ })[0]);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Detalhamento de receitas")).toBeInTheDocument();
    expect(within(dialog).getByText("70,0%")).toBeInTheDocument();
    expect(within(dialog).getByText("30,0%")).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: /Ver detalhes/ })[1]);
    expect(within(screen.getByRole("dialog")).getByText("Detalhamento de despesas")).toBeInTheDocument();
  });

  it("lançamentos recentes com sinal por tipo e atalho Ver todos", async () => {
    const onNavigateTab = vi.fn();
    setup({ onNavigateTab });
    const cimento = await screen.findByText("Cimento");
    const linha = cimento.closest("li") as HTMLElement;
    expect(linha).toHaveTextContent(/- R\$\s?150,00/);
    expect(screen.getByText("Sinal projeto").closest("li")).toHaveTextContent(/\+ R\$\s?2\.000,00/);
    // tipo sem sinal (ex.: transferência) e valor nulo vira 0
    expect(screen.getByText("Entre contas").closest("li")).toHaveTextContent(/^Entre contas.*R\$\s?0,00$/);
    fireEvent.click(screen.getByRole("button", { name: /Ver todos/ }));
    expect(onNavigateTab).toHaveBeenCalledWith("lancamentos");
    expect(sb.de("lancamentos", "limit")[0].args).toEqual([5]);
  });

  it("erro nos recentes mostra o vazio sem quebrar a tela", async () => {
    sb.resultado("lancamentos.select", { data: null, error: { message: "permission denied" } });
    setup();
    expect(await screen.findByText("Nenhum lançamento ainda")).toBeInTheDocument();
    expect(screen.getByText("Lucro líquido")).toBeInTheDocument();
  });

  it("o que pede ação abre o lançamento", () => {
    const onNavigateTab = vi.fn();
    setup({ onNavigateTab });
    fireEvent.click(screen.getByText("Título vencido"));
    expect(onNavigateTab).toHaveBeenLastCalledWith("lancamentos");
    expect(screen.getByTestId("busca")).toHaveTextContent("lancamento=l9");
  });
});
