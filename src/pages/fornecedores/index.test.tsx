import { clicarAcao } from "@/test/acoesLinha";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { supabaseFake } from "@/hooks/testing/supabaseFake";

/**
 * Cadastro de fornecedores com o Supabase dublado na fronteira: criar, editar,
 * excluir (soft delete com desfazer), validações, busca e permissão.
 */

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/hooks/testing/supabaseFake")).supabaseFake.client,
}));
const toastError = vi.fn();
const toastSuccess = vi.fn();
vi.mock("sonner", () => ({
  toast: { error: (...a: unknown[]) => toastError(...a), success: (...a: unknown[]) => toastSuccess(...a) },
}));

let permitido: Record<string, boolean> = {};
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    can: (_f: string, action = "view") => permitido[action] ?? true,
    getButtonProps: (_f: string, action = "edit") => {
      const ok = permitido[action] ?? true;
      return { disabled: !ok, title: "", "aria-disabled": !ok };
    },
    isAdmin: false,
  }),
}));
vi.mock("@/hooks/usePageTitle", () => ({ usePageTitle: vi.fn() }));
vi.mock("@/components/ui/sidebar", async (orig) => ({
  ...(await orig<typeof import("@/components/ui/sidebar")>()),
  useSidebar: () => ({ state: "expanded", isMobile: false, open: true, setOpenMobile: vi.fn() }),
}));
vi.mock("@/components/ModuleChipNav", () => ({ ModuleChipNav: () => null }));

import Fornecedores from "./index";

const CONCRETO = {
  id: "f1",
  nome: "Concreto Forte",
  cnpj: "11222333000181",
  contato: "Rui",
  email: "rui@concreto.com",
  telefone: "14999998888",
};
const ACO = { id: "f2", nome: "Aço Bom", cnpj: null, contato: null, email: null, telefone: null };

beforeEach(() => {
  vi.clearAllMocks();
  supabaseFake.reset();
  permitido = {};
  supabaseFake.respondRpc("get_user_empresa_id", { data: "emp-1" });
  supabaseFake.respond("fornecedores", "select", { data: [CONCRETO, ACO] });
});

const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <Fornecedores />
      </MemoryRouter>
    </QueryClientProvider>
  );

const novo = () => screen.getAllByRole("button", { name: /Novo fornecedor/ })[0];
const form = () => screen.getByRole("dialog", { name: /fornecedor/ });
const inserts = () => supabaseFake.callsTo("fornecedores", "insert");

describe("Fornecedores: entrega x prometido", () => {
  it("mostra o atraso médio de cada um e traço para quem não tem pedido", async () => {
    const base = { fornecedor_id: "f1", obra_id: "o1", obra_nome: "Obra", descricao: "Cimento" };
    supabaseFake.respondRpc("rpc_fornecedor_entregas", {
      data: [
        { ...base, pedido_id: "a", prometida_em: "2026-10-10", entregue_em: "2026-10-14" },
        { ...base, pedido_id: "b", prometida_em: "2026-10-10", entregue_em: "2026-10-10" },
      ],
    });
    const user = userEvent.setup();
    abrir();
    const linha = (await screen.findByText("Concreto Forte")).closest("tr")!;
    expect(await within(linha).findByText("+2 dias")).toBeInTheDocument();
    expect(within(screen.getByText("Aço Bom").closest("tr")!).queryByText(/dia/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Entrega x prometido/ }));
    expect(screen.getByText("+2 dias")).toBeInTheDocument();
  });
});

describe("Fornecedores: criar", () => {
  it("grava só os dígitos de CNPJ e telefone, na empresa do usuário", async () => {
    const user = userEvent.setup();
    abrir();
    await screen.findByText("Concreto Forte");

    await user.click(novo());
    const f = form();
    await user.type(within(f).getByLabelText(/Nome/), "  Areia Fina ");
    await user.type(within(f).getByLabelText("CNPJ"), "11444777000161");
    expect(within(f).getByLabelText("CNPJ")).toHaveValue("11.444.777/0001-61");
    await user.type(within(f).getByLabelText("Telefone"), "14988887777");
    await user.type(within(f).getByLabelText("Email"), "vendas@areia.com");
    await user.click(within(f).getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(inserts()).toHaveLength(1));
    expect(inserts()[0].payload).toEqual({
      nome: "Areia Fina",
      cnpj: "11444777000161",
      contato: null,
      email: "vendas@areia.com",
      telefone: "14988887777",
      empresa_id: "emp-1",
      categorias: [],
    });
    expect(toastSuccess).toHaveBeenCalledWith("Fornecedor adicionado");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("sem nome não grava", async () => {
    const user = userEvent.setup();
    abrir();
    await user.click(novo());
    const f = form();
    const nome = within(f).getByLabelText(/Nome/);
    nome.removeAttribute("required");
    await user.type(within(f).getByLabelText("Email"), "x@y.com");
    await user.click(within(f).getByRole("button", { name: "Salvar" }));

    expect(toastError).toHaveBeenCalledWith("O nome do fornecedor é obrigatório");
    expect(inserts()).toHaveLength(0);
    expect(form()).toBeInTheDocument();
  });

  it("CNPJ inválido e e-mail inválido mostram os dois erros e não gravam", async () => {
    const user = userEvent.setup();
    abrir();
    await user.click(novo());
    const f = form();
    await user.type(within(f).getByLabelText(/Nome/), "Areia");
    await user.type(within(f).getByLabelText("CNPJ"), "11444777000100");
    await user.type(within(f).getByLabelText("Email"), "vendas@areia");
    await user.click(within(f).getByRole("button", { name: "Salvar" }));

    expect(within(f).getByText("CNPJ inválido")).toBeInTheDocument();
    expect(within(f).getByText("E-mail inválido")).toBeInTheDocument();
    expect(inserts()).toHaveLength(0);
  });

  it("CNPJ já cadastrado (unique do banco) mostra a mensagem específica e mantém os dados", async () => {
    supabaseFake.respond("fornecedores", "insert", {
      error: {
        code: "23505",
        message: 'duplicate key value violates unique constraint "fornecedores_unique_empresa_cnpj"',
      },
    });
    const user = userEvent.setup();
    abrir();
    await user.click(novo());
    const f = form();
    await user.type(within(f).getByLabelText(/Nome/), "Areia");
    await user.type(within(f).getByLabelText("CNPJ"), "11222333000181");
    await user.click(within(f).getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("CNPJ já cadastrado para outro fornecedor"));
    expect(within(form()).getByLabelText(/Nome/)).toHaveValue("Areia");
  });

  it("outro erro do servidor avisa com mensagem segura e não fecha", async () => {
    supabaseFake.respond("fornecedores", "insert", { error: { message: "permission denied for table fornecedores" } });
    const user = userEvent.setup();
    abrir();
    await user.click(novo());
    const f = form();
    await user.type(within(f).getByLabelText(/Nome/), "Areia");
    await user.click(within(f).getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith("Não foi possível salvar o fornecedor", {
        description: "Você não tem permissão para realizar esta ação.",
      })
    );
    expect(form()).toBeInTheDocument();
  });
});

describe("Fornecedores: editar e excluir", () => {
  it("editar carrega os dados formatados e atualiza pelo id", async () => {
    const user = userEvent.setup();
    abrir();
    const linha = (await screen.findByText("Concreto Forte")).closest("tr") as HTMLElement;

    await clicarAcao(user, linha, "Editar");
    const f = form();
    expect(within(f).getByLabelText("CNPJ")).toHaveValue("11.222.333/0001-81");
    expect(within(f).getByLabelText("Telefone")).toHaveValue("(14) 99999-8888");
    await user.clear(within(f).getByLabelText("Email"));
    await user.click(within(f).getByRole("button", { name: "Atualizar" }));

    await waitFor(() => expect(supabaseFake.callsTo("fornecedores", "update")).toHaveLength(1));
    const [upd] = supabaseFake.callsTo("fornecedores", "update");
    expect(upd.payload).toMatchObject({ nome: "Concreto Forte", email: null, cnpj: "11222333000181" });
    expect(upd.chain).toContainEqual(["eq", ["id", "f1"]]);
    expect(toastSuccess).toHaveBeenCalledWith("Fornecedor atualizado");
  });

  it("excluir pede confirmação, usa o RPC de soft delete e oferece desfazer", async () => {
    const user = userEvent.setup();
    abrir();
    const linha = (await screen.findByText("Concreto Forte")).closest("tr") as HTMLElement;

    await clicarAcao(user, linha, "Excluir");
    expect(supabaseFake.rpcCalls.some((c) => c.fn === "rpc_soft_delete")).toBe(false);
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Excluir" }));

    await waitFor(() =>
      expect(supabaseFake.rpcCalls).toContainEqual({
        fn: "rpc_soft_delete",
        args: { p_tabela: "fornecedores", p_id: "f1" },
      })
    );
    const [titulo, opts] = toastSuccess.mock.calls.at(-1) as [string, { action: { onClick: () => Promise<void> } }];
    expect(titulo).toBe("Fornecedor excluído");
    await opts.action.onClick();
    expect(supabaseFake.rpcCalls).toContainEqual({
      fn: "rpc_restaurar",
      args: { p_tabela: "fornecedores", p_id: "f1" },
    });
    expect(toastSuccess).toHaveBeenLastCalledWith("Fornecedor restaurado");
  });

  it("erro ao excluir avisa e mantém a confirmação", async () => {
    supabaseFake.respondRpc("rpc_soft_delete", { error: { message: "x" } });
    const user = userEvent.setup();
    abrir();
    const linha = (await screen.findByText("Concreto Forte")).closest("tr") as HTMLElement;
    await clicarAcao(user, linha, "Excluir");
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Excluir" }));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith("Não foi possível excluir o fornecedor", expect.anything())
    );
    expect(toastSuccess).not.toHaveBeenCalled();
  });
});

describe("Fornecedores: lista, busca e estados", () => {
  it("busca por CNPJ (com ou sem máscara) e por nome; sem resultado oferece limpar", async () => {
    const user = userEvent.setup();
    abrir();
    await screen.findByText("Concreto Forte");
    const busca = screen.getAllByPlaceholderText("Buscar por nome ou CNPJ")[0];

    await user.type(busca, "22.333");
    expect(screen.getByText("Concreto Forte")).toBeInTheDocument();
    expect(screen.queryByText("Aço Bom")).not.toBeInTheDocument();

    await user.clear(busca);
    await user.type(busca, "aço");
    expect(screen.getByText("Aço Bom")).toBeInTheDocument();
    expect(screen.queryByText("Concreto Forte")).not.toBeInTheDocument();

    await user.clear(busca);
    await user.type(busca, "inexistente");
    expect(screen.getByText("Nenhum resultado encontrado")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpar filtros" }));
    expect(screen.getByText("Aço Bom")).toBeInTheDocument();
  });

  it("lista vazia oferece criar o primeiro", async () => {
    supabaseFake.respond("fornecedores", "select", { data: [] });
    abrir();
    expect(await screen.findByText("Nenhum fornecedor cadastrado")).toBeInTheDocument();
  });

  it("erro ao carregar mostra o estado de erro e tenta de novo", async () => {
    // Só a lista da página (select "*"); a lista enxuta do Reconciliar é outra consulta.
    let falhou = false;
    supabaseFake.respondWith("fornecedores", "select", (call) => {
      if (call.chain[0]?.[1]?.[0] !== "*") return { data: [] };
      if (falhou) return { data: [ACO] };
      falhou = true;
      return { error: { message: "boom" } };
    });
    const user = userEvent.setup();
    abrir();

    expect(await screen.findByText("Não foi possível carregar os fornecedores")).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith("Não foi possível carregar os fornecedores", expect.anything());
    await user.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Aço Bom")).toBeInTheDocument();
  });

  it("sem permissão de escrita: sem ações, sem Reconciliar e Novo travado", async () => {
    permitido = { edit: false, create: false, delete: false };
    abrir();
    await screen.findByText("Concreto Forte");

    expect(screen.queryByRole("button", { name: "Editar fornecedor" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Excluir fornecedor" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Reconciliar/ })).not.toBeInTheDocument();
    expect(novo()).toBeDisabled();
  });

  it("sem permissão de criar, o vazio não oferece Novo fornecedor", async () => {
    permitido = { create: false };
    supabaseFake.respond("fornecedores", "select", { data: [] });
    abrir();
    const titulo = await screen.findByText("Nenhum fornecedor cadastrado");
    expect(within(titulo.parentElement as HTMLElement).queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("Fornecedores: compras e nota", () => {
  it("soma as compras do ano por fornecedor e tira a média das notas", async () => {
    supabaseFake.respond("obra_conta_lancamento", "select", {
      data: [
        { fornecedor_id: "f1", obra_id: "o1", valor: 1000 },
        { fornecedor_id: "f1", obra_id: "o2", valor: 500 },
      ],
    });
    supabaseFake.respond("fornecedor_avaliacao", "select", {
      data: [
        { fornecedor_id: "f1", nota_geral: 4 },
        { fornecedor_id: "f1", nota_geral: 5 },
      ],
    });
    abrir();
    expect(await screen.findByText(/1\.500/)).toBeInTheDocument();
    expect(screen.getByText("2 obras")).toBeInTheDocument();
    expect(screen.getByText("4,5")).toBeInTheDocument();
  });
});

describe("Fornecedores: categorias, ordem e painel", () => {
  const AREIA = { ...ACO, id: "f3", nome: "Areia Fina", categorias: ["Agregados", "Frete", "Locação"] };
  beforeEach(() => {
    supabaseFake.respond("fornecedores", "select", {
      data: [ACO, AREIA, { ...CONCRETO, categorias: ["Concreto"] }],
    });
    supabaseFake.respond("obra_conta_lancamento", "select", {
      data: [{ fornecedor_id: "f1", obra_id: "o1", valor: 900 }],
    });
  });
  const nomes = () =>
    screen
      .getAllByRole("row")
      .map((l) => /Concreto Forte|Aço Bom|Areia Fina/.exec(l.textContent ?? "")?.[0])
      .filter(Boolean);

  it("abre por comprado no ano; o menu e o cabeçalho mudam a mesma ordem", async () => {
    const user = userEvent.setup();
    abrir();
    await screen.findByText("Concreto Forte");
    expect(nomes()).toEqual(["Concreto Forte", "Aço Bom", "Areia Fina"]);
    expect(screen.getByText("3 fornecedores")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Ordenar: comprado no ano" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "nome" }));
    expect(nomes()).toEqual(["Aço Bom", "Areia Fina", "Concreto Forte"]);

    await user.click(screen.getByRole("button", { name: "Fornecedor" }));
    expect(nomes()).toEqual(["Concreto Forte", "Areia Fina", "Aço Bom"]);
    expect(screen.getByRole("button", { name: "Ordenar: pela coluna" })).toBeInTheDocument();
  });

  it("o atalho de categoria liga e desliga o filtro; a linha resume o que não cabe", async () => {
    const user = userEvent.setup();
    abrir();
    const linha = (await screen.findByText("Areia Fina")).closest("tr")!;
    expect(within(linha).getByText("+1")).toHaveAttribute("title", "Locação");
    expect(within(screen.getByText("Aço Bom").closest("tr")!).getByText("Sem categoria")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Agregados", pressed: false }));
    expect(nomes()).toEqual(["Areia Fina"]);
    expect(screen.getAllByText("1 de 3").length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Agregados", pressed: true }));
    expect(nomes()).toHaveLength(3);
  });

  it("a linha abre o painel; Editar troca o painel pelo formulário", async () => {
    const user = userEvent.setup();
    abrir();
    await user.click(await screen.findByText("Concreto Forte"));
    const painel = await screen.findByRole("dialog", { name: "Concreto Forte" });
    expect(within(painel).getByText(/11\.222\.333\/0001-81/)).toBeInTheDocument();
    expect(within(painel).getByRole("button", { name: /Abrir ficha completa/ })).toBeInTheDocument();
    await user.click(within(painel).getByRole("button", { name: "Editar" }));
    expect(await screen.findByRole("dialog", { name: "Editar fornecedor" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Concreto Forte" })).not.toBeInTheDocument();
  });

  it("avisa das cotações com nome solto e abre a reconciliação; sem edição, não avisa", async () => {
    supabaseFake.respond("obra_cotacao_proposta", "select", {
      data: [
        { fornecedor_nome: "Casa X", cotacao: null },
        { fornecedor_nome: "Casa X", cotacao: null },
      ],
    });
    const user = userEvent.setup();
    const { unmount } = abrir();
    expect(await screen.findByText(/2 cotações estão com o nome/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reconciliar" }));
    expect(await screen.findByRole("dialog", { name: "Reconciliar cotações" })).toBeInTheDocument();
    unmount();

    permitido = { edit: false };
    abrir();
    await screen.findByText("Concreto Forte");
    expect(screen.queryByText(/com o nome/)).not.toBeInTheDocument();
  });
});
