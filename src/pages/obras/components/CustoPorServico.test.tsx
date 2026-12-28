import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fake } from "@/pages/obras/testing/supabaseFake";

// SPEC 219: cada serviço projetado pelo próprio ritmo; nenhum número antes de todas as partes chegarem.

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/pages/obras/testing/supabaseFake")).fake.supabase,
}));
vi.mock("@/hooks/useMoneyMask", () => ({ useMoneyMask: () => (v: number) => `R$ ${v.toFixed(0)}` }));

import { CustoPorServico } from "./CustoPorServico";

const no = (id: string, i: number) => ({
  id,
  nome: id,
  nivel: "etapa",
  parent_id: null,
  ordem: i,
  created_at: "2026-01-01",
  data_inicio: null,
  data_fim: null,
});
const tarefas = (frente: string, prontas: number, total: number) =>
  Array.from({ length: total }, (_, n) => ({
    id: `${frente}${n}`,
    obra_frente_id: frente,
    status: n < prontas ? "concluida" : "pendente",
    created_at: "2026-01-01",
  }));

type Dados = Record<string, unknown[] | Error>;
const base: Dados = {
  obra_frente: ["Alvenaria", "Pintura", "Forro"].map(no),
  tarefas: [...tarefas("Alvenaria", 7, 10), ...tarefas("Pintura", 0, 2)],
  obra_orcamento_etapa: ["Alvenaria", "Pintura", "Forro"].map((f) => ({ obra_frente_id: f, valor_previsto: 50000 })),
  obra_conta_lancamento: [
    { id: "1", tipo: "despesa", valor: 40500, obra_frente_id: "Alvenaria" },
    { id: "2", tipo: "despesa", valor: 300, obra_frente_id: null },
  ],
};

function montar(dados: Dados = base) {
  responder(dados);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <CustoPorServico obraId="obra-1" />
    </QueryClientProvider>
  );
}
function responder(dados: Dados) {
  fake.responder((c) => {
    const d = dados[c.tabela];
    return d instanceof Error ? { data: null, error: d } : { data: d ?? [], error: null };
  });
}

describe("CustoPorServico", () => {
  beforeEach(() => fake.reset());

  it("diz em quanto cada serviço e a obra terminam", async () => {
    montar();
    const lista = await screen.findByRole("list", { name: "Custo por serviço" });
    const [alvenaria, pintura, forro] = within(lista).getAllByRole("listitem");
    expect(alvenaria).toHaveTextContent("70% pronto · 81% do previsto gasto");
    expect(alvenaria).toHaveTextContent("Termina em R$ 57857");
    expect(alvenaria).toHaveTextContent("R$ 7857 acima do previsto");
    expect(pintura).toHaveTextContent("0% pronto · nenhuma despesa lançada");
    expect(pintura).toHaveTextContent("No previsto");
    expect(forro).toHaveTextContent("Sem tarefas para medir");
    expect(screen.getByTestId("custo-da-obra")).toHaveTextContent("R$ 157857");
    expect(
      screen.getByText("Há R$ 300 em despesas sem serviço previsto, já consideradas no total.")
    ).toBeInTheDocument();
  });

  it("serviço pronto diz em quanto terminou", async () => {
    montar({ ...base, tarefas: tarefas("Alvenaria", 2, 2) });
    expect(await screen.findByText("Terminou em")).toBeInTheDocument();
    // o serviço e a obra: a despesa solta cabe no saldo dos outros serviços
    expect(screen.getAllByText("R$ 9500 abaixo do previsto")).toHaveLength(2);
  });

  it("sem previsto explica onde preencher", async () => {
    montar({ ...base, obra_orcamento_etapa: [] });
    expect(await screen.findByText(/Preencha o previsto de cada serviço/)).toBeInTheDocument();
    expect(screen.queryByTestId("custo-da-obra")).toBeNull();
  });

  it("falha em uma parte não vira número errado, e dá para tentar de novo", async () => {
    montar({ ...base, tarefas: new Error("x") });
    expect(await screen.findByText("Não foi possível calcular o custo por serviço.")).toBeInTheDocument();
    expect(screen.queryByTestId("custo-da-obra")).toBeNull();
    responder(base);
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(screen.getByTestId("custo-da-obra")).toBeInTheDocument());
  });

  it("mostra cinco serviços e abre o resto", async () => {
    const nomes = ["a", "b", "c", "d", "e", "f"];
    montar({
      obra_frente: nomes.map(no),
      obra_orcamento_etapa: nomes.map((f) => ({ obra_frente_id: f, valor_previsto: 10 })),
    });
    fireEvent.click(await screen.findByRole("button", { name: "Ver todos (6)" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "Ver menos" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
  });
});
