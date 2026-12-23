import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Proposta } from "@/hooks/usePropostas";

/**
 * Página da proposta: os quatro passos, gravação, fluxo, status, exclusão e
 * conversão em projeto. Os hooks de dados são dublês; as telas são as reais.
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
const falharNoServidor = (m: Mut) =>
  m.mutate.mockImplementationOnce((_v: unknown, opts?: MutateOpts) => opts?.onError?.(new Error("boom")));

let propostas: Proposta[] = [];
let role = "admin";
let podeCriar = true;
let podeEditar = true;
let podeExcluir = true;
let mocks: Record<string, Mut> = {};
let gravadas: Record<string, unknown>[] = [];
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
  usePropostaDisciplinas: () => ({ data: gravadas, isFetched: true }),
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
vi.mock("@/hooks/useFluxosDisciplinas", () => ({
  useFluxosDisciplinas: () => ({
    data: [
      {
        id: "f1",
        nome: "Residencial",
        disciplinas: [
          { ordem: 1, nome: "Arquitetônico", checklist_padrao: [{ texto: "Anteprojeto", duracao_dias_uteis: 10 }] },
          { ordem: 2, nome: "Estrutural", duracao_dias_uteis: 20 },
        ],
      },
    ],
  }),
}));
vi.mock("./hooks/useMediaDoFluxo", () => ({ useMediaDoFluxo: () => ({ data: { projetos: 3, dias: 40 } }) }));
const projeto = vi.hoisted(() => ({
  gravados: undefined as { nome: string; area: number; arquivo: null; folha: null }[] | undefined,
  salvar: { mutate: vi.fn(), isPending: false },
}));
vi.mock("./hooks/useProjetoLido", () => ({
  useProjetoLido: () => ({ data: projeto.gravados }),
  useSalvarProjetoLido: () => projeto.salvar,
}));
vi.mock("./components/pagina/LerProjetoDialog", () => ({
  LerProjetoDialog: ({ onUsar }: { onUsar: (a: unknown[], area: number | null) => void }) => (
    <>
      <button onClick={() => onUsar([{ nome: "Sala", area: 24.6, arquivo: null, folha: null }], 24.6)}>
        usa e troca
      </button>
      <button onClick={() => onUsar([{ nome: "Sala", area: 24.6, arquivo: null, folha: null }], null)}>
        usa e mantém
      </button>
    </>
  ),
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

import PropostaPagina from "./PropostaPagina";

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
  gravadas = [];
  projeto.gravados = undefined;
  projeto.salvar.mutate.mockImplementation((_: unknown, o?: { onSuccess?: () => void }) => o?.onSuccess?.());
  mocks = {
    create: mut({ id: "nova" }),
    update: mut(),
    remove: mut(),
    restore: mut(),
    converter: mut("proj-9"),
    disciplinas: mut(),
  };
});

const abrir = (rota = "/gestao/propostas/nova") =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[rota]}>
        <Routes>
          <Route path="/gestao/propostas/nova" element={<PropostaPagina />} />
          <Route path="/gestao/propostas/:id" element={<PropostaPagina />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );

const botao = (nome: string | RegExp) => screen.getByRole("button", { name: nome });
const salvar = () => botao("Salvar rascunho");
const passo = (nome: string) => botao(new RegExp(nome));
const payload = () => mocks.create.mutate.mock.calls[0][0] as Record<string, unknown>;

describe("Nova proposta", () => {
  it("sugere o próximo código, grava validade de 30 dias e leva ao passo do fluxo", async () => {
    const user = userEvent.setup();
    abrir();
    await user.type(screen.getByLabelText("Título *"), "Clínica Sul");
    await user.click(botao("Continuar"));

    expect(payload()).toMatchObject({ titulo: "Clínica Sul", codigo: "PROP-009" });
    expect(payload().validade! > new Date().toISOString().slice(0, 10)).toBe(true);
    expect(mocks.disciplinas.mutate).not.toHaveBeenCalled();
    expect(toastSuccess).toHaveBeenCalledWith("Proposta criada");
    expect(navigate).toHaveBeenCalledWith("/gestao/propostas/nova?passo=2", { replace: true });
  });

  it("sem título, ou só com espaços, não grava", async () => {
    const user = userEvent.setup();
    abrir();
    await user.type(screen.getByLabelText("Título *"), "   ");
    await user.click(botao("Continuar"));
    expect(toastError).toHaveBeenCalledWith("Título é obrigatório");
    expect(mocks.create.mutate).not.toHaveBeenCalled();
  });

  it("tipo Obra esconde a área e manda o tipo no payload", async () => {
    const user = userEvent.setup();
    abrir();
    expect(screen.getByLabelText("Área (m²)")).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Obra / serviço" }));
    expect(screen.queryByLabelText("Área (m²)")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Título *"), "Cozinha planejada");
    await user.click(salvar());
    expect(payload().tipo).toBe("obra");
  });

  it("vincular a lead troca o vínculo (não manda cliente junto)", async () => {
    const user = userEvent.setup();
    abrir();
    await user.type(screen.getByLabelText("Título *"), "X");
    await user.click(screen.getByRole("radio", { name: "Lead (prospecto)" }));
    expect(screen.getByRole("combobox", { name: "Lead" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Cliente" })).not.toBeInTheDocument();
    await user.click(salvar());
    expect(payload().cliente_id).toBeUndefined();
  });

  it("erro do servidor avisa e mantém o que foi digitado", async () => {
    falharNoServidor(mocks.create);
    const user = userEvent.setup();
    abrir();
    await user.type(screen.getByLabelText("Título *"), "Clínica Sul");
    await user.click(salvar());
    expect(toastError).toHaveBeenCalledWith("Erro ao criar");
    expect(screen.getByLabelText("Título *")).toHaveValue("Clínica Sul");
  });

  it("o fluxo traz disciplinas, entregáveis e prazo, e a proposta guarda o vínculo", async () => {
    const user = userEvent.setup();
    abrir("/gestao/propostas/p1?passo=2");
    await user.click(botao("Residencial"));

    expect(screen.getByLabelText("Disciplina 1")).toHaveValue("Arquitetônico");
    expect(screen.getByLabelText("Entregáveis da disciplina 1")).toHaveValue("Anteprojeto");
    expect(screen.getByLabelText("Prazo da disciplina 2")).toHaveValue("20");
    await user.type(screen.getByLabelText("Revisões da disciplina 1"), "2");
    await user.type(screen.getByLabelText("Valor da disciplina 1"), "480000");
    await user.click(botao(/Somar 10 dias/));
    await user.click(salvar());

    expect(mocks.update.mutate.mock.calls[0][0]).toMatchObject({ id: "p1", fluxo_id: "f1" });
    expect(mocks.disciplinas.mutate.mock.calls[0][0]).toMatchObject({
      disciplinas: [
        { disciplina: "Arquitetônico", prazo_dias: 10, revisoes_incluidas: 2, valor_venda: 4800, etapa: 1 },
        { disciplina: "Estrutural", prazo_dias: 20, etapa: 2 },
      ],
    });
  });

  it("trocar de fluxo com disciplinas digitadas pede confirmação", async () => {
    gravadas = [{ id: "d1", disciplina: "PPCI", valor_venda: 100 }];
    const user = userEvent.setup();
    abrir("/gestao/propostas/p1?passo=2");
    await user.click(botao("Residencial"));
    expect(screen.getByLabelText("Disciplina 1")).toHaveValue("PPCI");
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Substituir" }));
    expect(screen.getByLabelText("Disciplina 1")).toHaveValue("Arquitetônico");
  });

  it("linha com conteúdo e sem nome não grava; linha vazia é ignorada", async () => {
    const user = userEvent.setup();
    abrir("/gestao/propostas/p1?passo=2");
    await user.click(botao("Adicionar disciplina"));
    await user.type(screen.getByLabelText("Valor da disciplina 1"), "150000");
    await user.click(salvar());
    expect(toastError).toHaveBeenCalledWith("Preencha a descrição das linhas com valores ou remova essas linhas.");
    expect(mocks.update.mutate).not.toHaveBeenCalled();

    await user.click(botao("Remover disciplina 1"));
    await user.click(botao("Adicionar disciplina"));
    await user.click(salvar());
    expect(mocks.disciplinas.mutate).toHaveBeenCalledWith({ propostaId: "p1", disciplinas: [] }, expect.anything());
  });

  it("valor e prazo não aceitam negativo", async () => {
    const user = userEvent.setup();
    abrir("/gestao/propostas/p1?passo=3");
    await user.clear(screen.getByLabelText("Valor Proposto"));
    await user.type(screen.getByLabelText("Valor Proposto"), "-500");
    await user.clear(screen.getByLabelText("Prazo (dias)"));
    await user.type(screen.getByLabelText("Prazo (dias)"), "-10");
    await user.click(salvar());
    const enviado = mocks.update.mutate.mock.calls[0][0] as Record<string, number>;
    expect(enviado.valor_proposto).toBe(5);
    expect(enviado.prazo_estimado_dias ?? 0).toBeGreaterThanOrEqual(0);
  });
});

describe("Página de uma proposta existente", () => {
  it("abre no resumo; editar volta ao primeiro passo preenchido e salva pelo id", async () => {
    const user = userEvent.setup();
    abrir("/gestao/propostas/p1");
    await user.click(botao("Editar"));

    const titulo = screen.getByLabelText("Título *");
    expect(titulo).toHaveValue("Residência Almeida");
    await user.clear(titulo);
    await user.type(titulo, "Residência Almeida II");
    await user.click(salvar());

    expect(mocks.update.mutate.mock.calls[0][0]).toMatchObject({
      id: "p1",
      titulo: "Residência Almeida II",
      codigo: "PROP-007",
      valor_proposto: 120000,
    });
    expect(mocks.disciplinas.mutate).toHaveBeenCalledWith({ propostaId: "p1", disciplinas: [] }, expect.anything());
    expect(toastSuccess).toHaveBeenCalledWith("Proposta atualizada");
  });

  it("falha ao gravar as disciplinas avisa mas a proposta conta como salva", async () => {
    falharNoServidor(mocks.disciplinas);
    const user = userEvent.setup();
    abrir("/gestao/propostas/p1?passo=1");
    await user.click(salvar());
    expect(toastError).toHaveBeenCalledWith("Proposta salva, mas houve erro ao salvar as disciplinas");
    expect(toastSuccess).toHaveBeenCalledWith("Proposta atualizada");
  });

  it("enviar manualmente muda o status para enviada", async () => {
    const user = userEvent.setup();
    abrir("/gestao/propostas/p1");
    await user.click(botao("Enviei manualmente"));
    expect(mocks.update.mutate).toHaveBeenCalledWith({ id: "p1", status: "enviada" }, expect.anything());
    expect(toastSuccess).toHaveBeenCalledWith("Proposta Enviada");
  });

  it("aceitar muda para aceita; recusar pede confirmação", async () => {
    const user = userEvent.setup();
    abrir("/gestao/propostas/p2");
    await user.click(botao("Recusada"));
    expect(mocks.update.mutate).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Marcar recusada" }));
    expect(mocks.update.mutate).toHaveBeenCalledWith({ id: "p2", status: "recusada" }, expect.anything());
    await user.click(botao("Aceita"));
    expect(mocks.update.mutate).toHaveBeenCalledWith({ id: "p2", status: "aceita" }, expect.anything());
  });

  it("erro ao mudar status avisa", async () => {
    falharNoServidor(mocks.update);
    const user = userEvent.setup();
    abrir("/gestao/propostas/p1");
    await user.click(botao("Enviei manualmente"));
    expect(toastError).toHaveBeenCalledWith("Erro");
  });

  it("excluir pede confirmação, oferece desfazer e volta para a lista", async () => {
    const user = userEvent.setup();
    abrir("/gestao/propostas/p1");
    await user.click(botao("Excluir"));
    expect(mocks.remove.mutate).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Excluir" }));

    expect(mocks.remove.mutate).toHaveBeenCalledWith("p1", expect.anything());
    expect(navigate).toHaveBeenCalledWith("/gestao/propostas");
    const [titulo, opts] = toastSuccess.mock.calls.at(-1) as [string, { action: { onClick: () => void } }];
    expect(titulo).toBe("Proposta removida");
    opts.action.onClick();
    expect(mocks.restore.mutate).toHaveBeenCalledWith("p1", expect.anything());
  });

  it("aceita fica congelada: campos travados e sem salvar", () => {
    propostas = [base({ status: "aceita" })];
    abrir("/gestao/propostas/p1?passo=1");
    expect(screen.getByLabelText("Título *")).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Salvar/ })).not.toBeInTheDocument();
    expect(screen.getByText(/estão congelados como/)).toBeInTheDocument();
  });

  it("sem permissão de edição não edita, não muda status nem exclui", () => {
    podeEditar = false;
    podeExcluir = false;
    abrir("/gestao/propostas/p1");
    for (const nome of ["Editar", "Excluir", "Enviei manualmente", "Enviar proposta"])
      expect(screen.queryByRole("button", { name: nome })).not.toBeInTheDocument();
  });

  it("proposta que não existe oferece voltar", async () => {
    const user = userEvent.setup();
    abrir("/gestao/propostas/xx");
    await user.click(botao("Voltar para a lista"));
    expect(navigate).toHaveBeenCalledWith("/gestao/propostas");
  });

  it("passos navegam sem gravar", async () => {
    const user = userEvent.setup();
    abrir("/gestao/propostas/p1");
    await user.click(passo("Valores e parcelas"));
    expect(screen.getByLabelText("Valor Proposto")).toHaveValue("120.000,00");
    expect(mocks.update.mutate).not.toHaveBeenCalled();
  });
});

describe("Converter em projeto", () => {
  const converter = async () => {
    const user = userEvent.setup();
    abrir("/gestao/propostas/p2");
    await user.click(botao("Aceitar e criar projeto"));
    const dlg = screen.getByRole("dialog", { name: /Converter em Projeto/ });
    await user.click(within(dlg).getByRole("button", { name: "Criar projeto" }));
  };

  it("chama o RPC e abre o faturamento do projeto novo", async () => {
    await converter();
    expect(mocks.converter.mutate).toHaveBeenCalledWith("p2", expect.anything());
    expect(toastSuccess).toHaveBeenCalledWith("Proposta aceita, projeto criado", expect.anything());
    expect(screen.getByText("Faturamento do projeto proj-9")).toBeInTheDocument();
  });

  it("erro avisa e não abre o faturamento", async () => {
    falharNoServidor(mocks.converter);
    await converter();
    expect(toastError).toHaveBeenCalledWith("Erro na conversão");
    expect(screen.queryByText(/Faturamento do projeto/)).not.toBeInTheDocument();
  });

  it("no limite do plano abre o diálogo de limite, não o erro genérico", async () => {
    mocks.converter.mutate.mockImplementationOnce((_v: unknown, opts?: MutateOpts) =>
      opts?.onError?.({ message: "capacidade:projetos", hint: "10" })
    );
    await converter();
    expect(toastError).not.toHaveBeenCalledWith("Erro na conversão");
    expect(screen.getByTestId("desbloqueio")).toHaveTextContent("projetos:10");
  });
});

describe("Ambientes do projeto do cliente (SPEC 210)", () => {
  it("usar a leitura preenche a área e grava os ambientes junto com a proposta nova", async () => {
    abrir();
    await userEvent.type(screen.getByLabelText(/Título/), "Residência Lago");
    await userEvent.click(botao("Ler do projeto"));
    await userEvent.click(botao("usa e troca"));
    expect(screen.getByLabelText("Área (m²)")).toHaveValue(24.6);
    expect(screen.getByText(/1 ambiente do projeto do cliente, somando 24,60 m²/)).toBeInTheDocument();
    expect(projeto.salvar.mutate).not.toHaveBeenCalled();
    await userEvent.click(salvar());
    expect(payload()).toMatchObject({ area_m2: 24.6 });
    expect(payload()).not.toHaveProperty("ambientes");
    expect(projeto.salvar.mutate.mock.calls[0][0]).toEqual({
      propostaId: "nova",
      ambientes: [{ nome: "Sala", area: 24.6, arquivo: null, folha: null }],
    });
  });

  it("mantém a área quando a pessoa não pediu a troca, e avisa se os ambientes não gravaram", async () => {
    projeto.salvar.mutate.mockImplementation((_: unknown, o?: { onError?: () => void }) => o?.onError?.());
    abrir("/gestao/propostas/p1?passo=1");
    await userEvent.click(botao("Ler do projeto"));
    await userEvent.click(botao("usa e mantém"));
    expect(screen.getByLabelText("Área (m²)")).toHaveValue(320);
    await userEvent.click(salvar());
    expect(toastError).toHaveBeenCalledWith(expect.stringContaining("ambientes do projeto"));
  });

  it("sem leitura nova, salvar não regrava os ambientes", async () => {
    projeto.gravados = [
      { nome: "Sala", area: 20, arquivo: null, folha: null },
      { nome: "Copa", area: 9, arquivo: null, folha: null },
    ];
    abrir("/gestao/propostas/p1?passo=1");
    expect(botao("Ver ambientes")).toBeInTheDocument();
    expect(screen.getByText(/2 ambientes do projeto do cliente, somando 29,00 m²/)).toBeInTheDocument();
    await userEvent.click(salvar());
    expect(mocks.update.mutate).toHaveBeenCalled();
    expect(projeto.salvar.mutate).not.toHaveBeenCalled();
  });
});
