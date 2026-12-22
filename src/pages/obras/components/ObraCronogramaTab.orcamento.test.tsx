import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ObraFrenteRow } from "@/pages/obras/hooks/useObraFrentes";
import { ObraCronogramaTab } from "./ObraCronogramaTab";

/** Visão Orçamento do cronograma: orçado x realizado e físico-financeiro juntos, só para quem vê dinheiro. */

let veDinheiro = true;
const fase = { id: "f1", empresa_id: "e1", obra_id: "o1", nome: "Estrutura", nivel: "fase", parent_id: null, ordem: 0 };

vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: () => veDinheiro }) }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/pages/obras/hooks/useObraFrentes", () => ({
  useObraFrentes: () => ({ data: [fase] as unknown as ObraFrenteRow[], isLoading: false }),
  useCreateFrente: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useUpdateFrente: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useDeleteFrente: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/pages/obras/hooks/useObraTarefas", () => ({
  useObraTarefas: () => ({ data: [] }),
  useCreateObraTarefa: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useUpdateObraTarefa: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useDeleteObraTarefa: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/pages/obras/hooks/useObraConta", () => ({ useObraConta: () => ({ data: [] }) }));
vi.mock("@/pages/obras/hooks/useObraOrcamento", () => ({
  useObraOrcamento: () => ({ data: [] }),
  useSaveOrcamentoEtapa: () => ({ mutate: vi.fn() }),
}));
vi.mock("@/pages/obras/hooks/useObraPlanejamentoMes", () => ({
  useObraPlanejamentoMes: () => ({ data: [] }),
  agruparPlanejamentoManual: () => new Map(),
}));
vi.mock("@/hooks/tarefas/useTarefas", () => ({
  usePessoasEmpresa: () => ({ data: [] }),
  useTarefaMutations: () => ({ atualizar: { mutateAsync: async () => {} } }),
}));
vi.mock("@/pages/obras/hooks/useFluxosObra", () => ({
  useFluxosObra: () => ({ data: [] }),
  useSalvarFluxoObra: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useExcluirFluxoObra: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("./ObraOrcadoRealizado", () => ({ ObraOrcadoRealizadoCard: () => <div>Tabela orçado x realizado</div> }));
vi.mock("./ObraFisicoFinanceiro", () => ({ ObraFisicoFinanceiro: () => <div>Grade físico-financeira</div> }));
vi.mock("./PreencherOrcado", () => ({ PreencherOrcado: () => <div>Preencher pela estimativa</div> }));

const tela = () => (
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter>
      <ObraCronogramaTab obraId="o1" projetoId={null} canEdit />
    </MemoryRouter>
  </QueryClientProvider>
);

beforeEach(() => {
  veDinheiro = true;
  const m = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  });
});

describe("ObraCronogramaTab · orçamento", () => {
  it("junta orçado x realizado e físico-financeiro numa visão só", async () => {
    render(tela());
    await userEvent.click(screen.getByRole("button", { name: /Orçamento/ }));
    expect(screen.getByText("Tabela orçado x realizado")).toBeInTheDocument();
    expect(screen.getByText("Grade físico-financeira")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Orçado pela estimativa" }));
    expect(screen.getByText("Preencher pela estimativa")).toBeInTheDocument();
  });

  it("sem permissão financeira a visão Orçamento não existe", () => {
    veDinheiro = false;
    render(tela());
    expect(screen.queryByRole("button", { name: /Orçamento/ })).toBeNull();
  });
});
