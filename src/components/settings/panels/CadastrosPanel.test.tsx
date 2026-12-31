import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createSupabaseFrom, type ChainQuery, type ChainResult } from "@/test/supabaseChain";

const h = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), pode: true }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: h.from, rpc: h.rpc } }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: () => h.pode }) }));

import { CadastrosPanel } from "./CadastrosPanel";

const categorias = [
  { id: "h", nome: "Honorários", tipo: "Receita" },
  { id: "s1", nome: "Software", tipo: "Despesa" },
  { id: "s2", nome: "Softwares", tipo: "Despesa" },
  { id: "v", nome: "Viagem", tipo: "Despesa" },
];
const centros = [
  { id: "c1", nome: "Obras", codigo: "01", ativo: true },
  { id: "c2", nome: "Parado", codigo: null, ativo: false },
];
let chamadas: ChainQuery[];
let responder: (q: ChainQuery) => ChainResult;
let erroRpc: Error | null;

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});

beforeEach(() => {
  vi.clearAllMocks();
  h.pode = true;
  erroRpc = null;
  responder = (q) => ({ data: q.op === "insert" ? { id: "n" } : q.table === "centros_custo" ? centros : categorias });
  const falso = createSupabaseFrom((q) => responder(q));
  chamadas = falso.calls;
  h.from.mockImplementation(falso.from);
  h.rpc.mockImplementation((nome: string) => {
    if (nome === "cadastros_financeiros_uso")
      return Promise.resolve({
        data: [
          { cadastro_id: "s1", usos: 8 },
          { cadastro_id: "s2", usos: 1 },
        ],
        error: null,
      });
    return Promise.resolve({ data: nome === "get_user_empresa_id" ? "emp" : null, error: erroRpc });
  });
});

async function montar() {
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CadastrosPanel />
    </QueryClientProvider>
  );
  await screen.findAllByText("Honorários");
  return user;
}

const acao = async (user: ReturnType<typeof userEvent.setup>, linha: string, item: string) => {
  await user.click(screen.getAllByRole("button", { name: `Mais ações de ${linha}` })[0]);
  await user.click(await screen.findByRole("menuitem", { name: item }));
};
const escolher = async (user: ReturnType<typeof userEvent.setup>, opcao: string) => {
  await user.click(screen.getByRole("combobox", { name: "Passar para" }));
  await user.click(await screen.findByRole("option", { name: opcao }));
};

describe("CadastrosPanel", () => {
  it("mostra o uso e filtra por tipo", async () => {
    const user = await montar();
    expect(within(screen.getByRole("table")).getByRole("row", { name: /^Software Despesa.* 8$/ })).toBeInTheDocument();
    await user.click(
      within(screen.getByRole("radiogroup", { name: "Mostrar" })).getByRole("radio", { name: "Receita" })
    );
    expect(within(screen.getByRole("table")).queryByText("Viagem")).not.toBeInTheDocument();
  });

  it("acusa parecidos e junta o menos usado no mais usado", async () => {
    const user = await montar();
    expect(screen.getByText('"Softwares" e "Software" parecem o mesmo cadastro.')).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Juntar" }));
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByText(/^1 lançamento usa este cadastro/)).toBeInTheDocument();
    await user.click(within(dialogo).getByRole("button", { name: "Juntar" }));
    await waitFor(() =>
      expect(h.rpc).toHaveBeenCalledWith("juntar_cadastro_financeiro", {
        p_tabela: "categorias_financeiras",
        p_de: "s2",
        p_para: "s1",
      })
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("excluir em uso pergunta para onde vão os lançamentos, só do mesmo tipo", async () => {
    const user = await montar();
    await acao(user, "Software", "Excluir");
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByRole("button", { name: "Excluir" })).toBeDisabled();
    await user.click(screen.getByRole("combobox", { name: "Passar para" }));
    expect((await screen.findAllByRole("option")).map((o) => o.textContent)).toEqual([
      "Softwares",
      "Viagem",
      "Deixar sem categoria",
    ]);
    await user.click(screen.getByRole("option", { name: "Deixar sem categoria" }));
    await user.click(within(dialogo).getByRole("button", { name: "Excluir" }));
    await waitFor(() =>
      expect(h.rpc).toHaveBeenCalledWith("rpc_soft_delete", { p_tabela: "categorias_financeiras", p_id: "s1" })
    );
  });

  it("excluir sem uso só confirma; recusa do banco avisa e mantém aberto", async () => {
    erroRpc = new Error("negado");
    const user = await montar();
    await acao(user, "Viagem", "Excluir");
    const aviso = await screen.findByRole("alertdialog");
    await user.click(within(aviso).getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Não foi possível salvar", expect.anything()));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("renomear recusa nome repetido e grava o novo", async () => {
    const user = await montar();
    await acao(user, "Viagem", "Renomear");
    const nome = screen.getByLabelText("Nome");
    await user.clear(nome);
    await user.type(nome, "SOFTWARE");
    expect(screen.getByText("Já existe um cadastro com esse nome.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
    await user.clear(nome);
    await user.type(nome, "Viagens");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(chamadas.find((c) => c.op === "update")?.payload).toEqual({ nome: "Viagens" }));
  });

  it("adiciona categoria do tipo escolhido e recusa repetida", async () => {
    const user = await montar();
    const campo = screen.getByRole("textbox", { name: "Nova categoria" });
    await user.type(campo, "viagem{Enter}");
    expect(toast.error).toHaveBeenCalledWith("Já existe uma categoria com esse nome");
    await user.clear(campo);
    await user.type(campo, "Consultoria");
    const tipo = screen.getByRole("radiogroup", { name: "Tipo da nova categoria" });
    await user.click(within(tipo).getByRole("radio", { name: "Receita" }));
    await user.click(screen.getByRole("button", { name: "Adicionar" }));
    await waitFor(() => expect(campo).toHaveValue(""));
    expect(chamadas.find((c) => c.op === "insert")?.payload).toMatchObject({ nome: "Consultoria", tipo: "Receita" });
  });

  it("centro de custo: pausa, edita o código e não oferece destino pausado", async () => {
    const user = await montar();
    await user.click(screen.getByRole("tab", { name: /Centros de custo/ }));
    await screen.findAllByText("Pausado");
    await acao(user, "Obras", "Pausar");
    await waitFor(() => expect(chamadas.find((c) => c.op === "update")?.payload).toEqual({ ativo: false }));
    await acao(user, "Parado", "Juntar com outro centro de custo");
    await escolher(user, "Obras");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await user.click(await screen.findByRole("button", { name: "Descartar alterações" }));
    await acao(user, "Obras", "Renomear");
    await user.type(screen.getByLabelText("Código (opcional)"), "A");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(chamadas.filter((c) => c.op === "update")[1]?.payload).toEqual({ nome: "Obras", codigo: "01A" })
    );
    await user.type(screen.getByRole("textbox", { name: "Novo centro de custo" }), "obras{Enter}");
    expect(toast.error).toHaveBeenCalledWith("Já existe um centro de custo com esse nome");
  });

  it("falha ao carregar aparece; sem permissão não oferece adicionar", async () => {
    h.pode = false;
    responder = () => ({ error: new Error("caiu") });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <CadastrosPanel />
      </QueryClientProvider>
    );
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });
});
