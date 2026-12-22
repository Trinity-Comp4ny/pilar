import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Proposta } from "@/hooks/usePropostas";

/**
 * Tela de Propostas: a lista, filtros e exclusão pela linha. A proposta em si é
 * testada em PropostaPagina.test.tsx.
 */

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
const toastError = vi.fn();
const toastSuccess = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    error: (...a: unknown[]) => toastError(...a),
    success: (...a: unknown[]) => toastSuccess(...a),
    info: vi.fn(),
  },
}));
vi.mock("@/lib/analytics", () => ({ analytics: { track: vi.fn() } }));

type MutateOpts = { onSuccess?: (data?: unknown) => void; onError?: (e: unknown) => void };
type Mut = { mutate: ReturnType<typeof vi.fn>; isPending: boolean };
const mut = (data?: unknown): Mut => ({
  mutate: vi.fn((_vars: unknown, opts?: MutateOpts) => opts?.onSuccess?.(data)),
  isPending: false,
});
let propostas: Proposta[] = [];
let role = "admin";
let podeCriar = true;
let podeEditar = true;
let podeExcluir = true;
let mocks: Record<string, Mut> = {};
const navigate = vi.fn();

vi.mock("@/hooks/usePropostas", async (orig) => ({
  ...(await orig<typeof import("@/hooks/usePropostas")>()),
  usePropostas: () => ({ data: propostas, isLoading: false }),
  useCreateProposta: () => mocks.create,
  useUpdateProposta: () => mocks.update,
  useDeleteProposta: () => mocks.remove,
  useRestoreProposta: () => mocks.restore,
  useConverterProposta: () => mocks.converter,
  useSalvarPropostaDisciplinas: () => mocks.disciplinas,
  usePropostaDisciplinas: () => ({ data: [], isFetched: true }),
}));
vi.mock("@/hooks/useUserRole", () => ({ useUserRole: () => ({ data: role }) }));
vi.mock("@/hooks/useNivelConfianca", () => ({ useNivelConfianca: () => ({ isAdmin: true, limites: null }) }));
vi.mock("@/components/trial/DesbloqueioNivel", () => ({
  DesbloqueioNivel: ({ recurso, limite }: { recurso: string; limite: number | null }) => (
    <div data-testid="desbloqueio">{`${recurso}:${limite}`}</div>
  ),
}));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    can: (f: string, action?: string) => {
      if (f === "estimativa_obra") return false;
      if (action === "edit") return podeEditar;
      if (action === "delete") return podeExcluir;
      return podeCriar;
    },
    getButtonProps: () => ({ disabled: !podeCriar, title: "", "aria-disabled": !podeCriar }),
    isAdmin: role === "admin",
  }),
}));
vi.mock("@/lib/supabaseQueries", () => ({
  fetchClientesLookup: async () => [{ id: "c1", nome: "Alfa Engenharia" }],
  fetchLeadsLookup: async () => [{ id: "l1", nome: "Ana Lima" }],
}));
vi.mock("./components/TemplatesManager", () => ({ TemplatesManager: () => null }));
vi.mock("./components/GerarPropostaDialog", () => ({ GerarPropostaDialog: () => null }));
vi.mock("@/pages/propostas/components/SmartInvoiceDialog", () => ({
  SmartInvoiceDialog: ({ projetoId }: { projetoId: string }) => <div>Faturamento do projeto {projetoId}</div>,
}));
vi.mock("./components/CapacidadeSimulacao", () => ({ CapacidadeSimulacao: () => null }));
vi.mock("./hooks/useConfigComercial", async (orig) => ({
  ...(await orig<typeof import("./hooks/useConfigComercial")>()),
  useConfigComercial: () => ({ data: undefined }),
  useSalvarConfigComercial: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/usePageTitle", () => ({ usePageTitle: vi.fn() }));
vi.mock("@/hooks/useRecentes", () => ({ useRegistrarPagina: vi.fn() }));
vi.mock("@/components/ui/sidebar", async (orig) => ({
  ...(await orig<typeof import("@/components/ui/sidebar")>()),
  useSidebar: () => ({ state: "expanded", isMobile: false, open: true, setOpenMobile: vi.fn() }),
}));
vi.mock("@/components/ModuleChipNav", () => ({ ModuleChipNav: () => null }));
vi.mock("react-router-dom", async (orig) => ({
  ...(await orig<typeof import("react-router-dom")>()),
  useNavigate: () => navigate,
}));

import Propostas from "./index";

const base = (p: Partial<Proposta>): Proposta => ({
  id: "p1",
  empresa_id: "e1",
  lead_id: null,
  cliente_id: "c1",
  codigo: "PROP-007",
  titulo: "Residência Almeida",
  area_m2: 320,
  localizacao: null,
  valor_proposto: 120000,
  custo_estimado: null,
  margem_estimada_pct: null,
  prazo_estimado_dias: 90,
  status: "rascunho",
  validade: "2099-12-31",
  projeto_id: null,
  dados_simulacao: null,
  observacao: null,
  contrato_enviado: false,
  contrato_assinado: false,
  contrato_recusado: false,
  created_at: "2026-10-01T10:00:00Z",
  cliente_nome: "Alfa Engenharia",
  ...p,
});

beforeEach(() => {
  vi.clearAllMocks();
  propostas = [
    base({}),
    base({ id: "p2", codigo: "PROP-008", titulo: "Galpão Logístico", status: "enviada", cliente_nome: "Beta" }),
  ];
  role = "admin";
  podeCriar = true;
  podeEditar = true;
  podeExcluir = true;
  mocks = {
    create: mut({ id: "nova" }),
    update: mut(),
    remove: mut(),
    restore: mut(),
    converter: mut("proj-9"),
    disciplinas: mut(),
  };
});

const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Propostas />
      </MemoryRouter>
    </QueryClientProvider>
  );

const novaProposta = () => screen.getAllByRole("button", { name: /Nova proposta/ })[0];
describe("Propostas: lista, filtros e permissão", () => {
  it("sem propostas mostra o vazio", () => {
    propostas = [];
    abrir();
    expect(screen.getByText("Nenhuma proposta cadastrada")).toBeInTheDocument();
  });

  it("busca ignora acento e caixa; sem resultado oferece limpar", async () => {
    const user = userEvent.setup();
    abrir();
    const busca = screen.getAllByPlaceholderText("Buscar por título ou cliente")[0];

    await user.type(busca, "GALPAO");
    expect(screen.getAllByText("Galpão Logístico").length).toBeGreaterThan(0);
    expect(screen.queryByText("Residência Almeida")).not.toBeInTheDocument();

    await user.clear(busca);
    await user.type(busca, "zzz");
    expect(screen.getByText("Nenhuma proposta encontrada")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpar filtros" }));
    expect(screen.getAllByText("Residência Almeida").length).toBeGreaterThan(0);
  });

  it("proposta com validade vencida aparece como expirada", () => {
    propostas = [base({ validade: "2020-01-01" })];
    abrir();
    expect(screen.getAllByText("Expirada").length).toBeGreaterThan(0);
  });

  it("a linha abre a página da proposta e Nova proposta abre a página nova", async () => {
    const user = userEvent.setup();
    abrir();
    await user.click(screen.getAllByText("Residência Almeida")[0]);
    expect(navigate).toHaveBeenCalledWith("/gestao/propostas/p1", { state: { nome: expect.any(String) } });
    await user.click(novaProposta());
    expect(navigate).toHaveBeenCalledWith("/gestao/propostas/nova");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("sem permissão de excluir, a linha não tem menu", () => {
    podeExcluir = false;
    abrir();
    expect(screen.queryByRole("button", { name: "Mais opções" })).not.toBeInTheDocument();
  });

  it("sem permissão no módulo, Nova proposta fica travada", () => {
    podeCriar = false;
    abrir();
    expect(novaProposta()).toBeDisabled();
  });
});
