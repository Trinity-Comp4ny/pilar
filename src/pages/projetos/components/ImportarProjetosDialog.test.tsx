import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChainQuery, ChainResult } from "@/test/supabaseChain";
import type { Celula } from "@/lib/planilha";

/** Trazer projetos de uma planilha ou de uma proposta (SPEC 202). */

const h = vi.hoisted(() => ({
  resolve: vi.fn<(q: ChainQuery) => ChainResult>(),
  calls: [] as ChainQuery[],
  rpc: vi.fn(),
  invoke: vi.fn(),
  lerPlanilha: vi.fn<() => Promise<Celula[][]>>(),
  baixarCsv: vi.fn(),
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
  veValor: true,
}));
vi.mock("@/integrations/supabase/client", async () => {
  const { createSupabaseFrom } = await import("@/test/supabaseChain");
  const chain = createSupabaseFrom((q) => h.resolve(q));
  h.calls = chain.calls;
  return { supabase: { from: chain.from, rpc: h.rpc, functions: { invoke: h.invoke } } };
});
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ profile: { empresa_id: "e1" } }) }));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ isAdmin: true, can: (f: string) => f !== "financeiro" || h.veValor }),
}));
vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/lib/planilha", async (original) => ({
  ...(await original<typeof import("@/lib/planilha")>()),
  lerPlanilha: h.lerPlanilha,
  baixarCsv: h.baixarCsv,
}));
vi.mock("@/components/trial/DesbloqueioNivel", () => ({
  DesbloqueioNivel: ({ limite, onOpenChange }: { limite: number; onOpenChange: (o: boolean) => void }) => (
    <button type="button" onClick={() => onOpenChange(false)}>
      Limite do plano: {limite}
    </button>
  ),
}));

import { ImportarProjetosDialog } from "./ImportarProjetosDialog";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const onOpenChange = vi.fn();
function abrir(existentes: string[] = []) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ImportarProjetosDialog
        open
        onOpenChange={onOpenChange}
        existentes={existentes}
        fluxos={[[{ nome: "Arquitetura", ordem: 1, checklist_padrao: [{ texto: "Estudo", duracao_dias_uteis: 5 }] }]]}
      />
    </QueryClientProvider>
  );
}
const enviar = (nome: string, type = "") =>
  fireEvent.change(screen.getByLabelText("Planilha de projetos ou proposta"), {
    target: { files: [new File(["x"], nome, { type })] },
  });
const criados = () => h.rpc.mock.calls.filter(([nome]) => nome === "create_projeto_completo").map(([, args]) => args);
const inseridos = (tabela: string) => h.calls.filter((c) => c.table === tabela && c.op === "insert");
const CABECALHO = ["Projeto", "Cliente", "Situação", "Valor", "Disciplinas"];

beforeEach(() => {
  vi.clearAllMocks();
  h.calls.length = 0;
  h.veValor = true;
  h.resolve.mockImplementation((q) =>
    q.table === "clientes" && q.op === "select"
      ? { data: [{ id: "c1", nome: "Construtora Seed", sobrenome: null }] }
      : { data: q.table === "projeto_disciplina_checklist" ? [{ id: "t1" }] : { id: "novo" }, error: null }
  );
  h.rpc.mockResolvedValue({ data: "p1", error: null });
});

describe("planilha", () => {
  it("confere antes de criar, liga o cliente que existe e cadastra só o que falta", async () => {
    h.lerPlanilha.mockResolvedValue([
      CABECALHO,
      ["Casa Aurora", "construtora seed", "Em andamento", 48000, "Arquitetura"],
      ["Loja Centro", "Cliente Novo", "A iniciar", 1000, ""],
      ["Repetido", "Cliente Novo", "Concluído", 1, ""],
    ]);
    abrir(["Repetido"]);
    enviar("projetos.xlsx");
    expect(await screen.findByText("3 projetos na planilha")).toBeInTheDocument();
    expect(screen.getByText("Já existe um com este nome.")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Repetido" })).not.toBeChecked();
    expect(h.rpc).not.toHaveBeenCalled();
    expect(h.invoke).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Criar 2 projetos" }));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith("2 projetos criados"));
    const [novo] = inseridos("clientes").map((c) => c.payload as { id: string; nome: string }[]);
    expect(novo).toEqual([{ id: expect.any(String), nome: "Cliente Novo", empresa_id: "e1" }]);
    expect(criados()).toEqual([
      expect.objectContaining({ p_nome: "Casa Aurora", p_cliente_id: "c1", p_valor_contrato: 48000 }),
      expect.objectContaining({ p_nome: "Loja Centro", p_cliente_id: novo[0].id }),
    ]);
    expect(inseridos("projeto_disciplinas")).toHaveLength(1);
    expect(inseridos("projeto_disciplina_checklist")).toHaveLength(1);
    // "Planejamento" é o padrão do banco: só a que está em andamento muda de situação.
    expect(h.calls.filter((c) => c.table === "projetos" && c.op === "update").map((c) => c.payload)).toEqual([
      { status: "Em andamento" },
    ]);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  describe("depois de criar", () => {
    const COM_PRAZO = ["Projeto", "Situação", "Valor", "Prazo", "Conclusão"];
    const criar = async (linhas: Celula[][], botao: RegExp) => {
      h.lerPlanilha.mockResolvedValue([COM_PRAZO, ...linhas]);
      abrir();
      enviar("a.csv");
      await userEvent.click(await screen.findByRole("button", { name: botao }));
      return screen.findByRole("dialog", { name: "Seu escritório em números" });
    };

    it("mostra o que a planilha diz, e fecha em Ver projetos", async () => {
      const tela = within(
        await criar(
          [
            ...["A", "B", "C", "D", "E", "F"].map((n) => [n, "Em andamento", 1000, "10/01/2020"]),
            ["G", "Em andamento", 500, ""],
            ["H", "Concluído", 1, "10/01/2020", "20/01/2020"],
          ],
          /Criar 8 projetos/
        )
      );
      expect(tela.getByText(/6\.500,00 em contratos/)).toBeInTheDocument();
      expect(tela.getByText("1 sem prazo na planilha")).toBeInTheDocument();
      expect(tela.getByText("1 de 1")).toBeInTheDocument();
      expect(tela.getByText("10 dias de atraso em média")).toBeInTheDocument();
      expect(tela.getAllByRole("listitem")).toHaveLength(5);
      expect(tela.getByText("E mais 1 com prazo vencido.")).toBeInTheDocument();
      expect(onOpenChange).not.toHaveBeenCalled();
      await userEvent.click(tela.getByRole("button", { name: "Ver projetos" }));
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it("sem atraso não lista nada, e quem não vê dinheiro não vê o valor", async () => {
      h.veValor = false;
      const tela = within(await criar([["A", "Em andamento", 1000, "10/01/2090"]], /Criar projeto/));
      expect(tela.queryByRole("list")).not.toBeInTheDocument();
      expect(tela.queryByText(/em contratos/)).not.toBeInTheDocument();
      expect(tela.getByText("sem prazo e conclusão na planilha")).toBeInTheDocument();
      await userEvent.keyboard("{Escape}");
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it("entregas no prazo aparecem como tal", async () => {
      const tela = within(await criar([["A", "Concluído", 1, "10/01/2020", "10/01/2020"]], /Criar projeto/));
      expect(tela.getByText("todos no prazo")).toBeInTheDocument();
    });
  });

  it("limite do plano para no meio, e o que já entrou sai da lista", async () => {
    h.lerPlanilha.mockResolvedValue([CABECALHO, ["A", ""], ["B", ""], ["C", ""]]);
    h.rpc
      .mockResolvedValueOnce({ data: "p1", error: null })
      .mockResolvedValue({ data: null, error: { message: "capacidade:projetos", hint: "1" } });
    abrir();
    enviar("a.csv");
    await userEvent.click(await screen.findByRole("button", { name: "Criar 3 projetos" }));
    expect(await screen.findByText("Limite do plano: 1")).toBeInTheDocument();
    expect(criados()).toHaveLength(2);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.queryByRole("checkbox", { name: "A" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Criar 2 projetos" })).toBeInTheDocument();
    fireEvent.click(screen.getByText("Limite do plano: 1"));
    expect(screen.queryByText("Limite do plano: 1")).not.toBeInTheDocument();
  });

  it("marcar e desmarcar muda quantos entram", async () => {
    h.lerPlanilha.mockResolvedValue([CABECALHO, ["A", ""], ["B", ""]]);
    abrir();
    enviar("a.csv");
    await userEvent.click(await screen.findByRole("checkbox", { name: "A" }));
    await userEvent.click(screen.getByRole("button", { name: "Criar projeto" }));
    await waitFor(() => expect(criados().map((c) => c.p_nome)).toEqual(["B"]));
  });

  it("marcar todos inclui o repetido, e desmarcar todos trava o botão", async () => {
    h.lerPlanilha.mockResolvedValue([CABECALHO, ["A", ""], ["B", ""]]);
    abrir(["B"]);
    enviar("a.csv");
    const todos = await screen.findByRole("checkbox", { name: "Marcar todos" });
    await userEvent.click(todos);
    expect(screen.getByRole("button", { name: "Criar 2 projetos" })).toBeEnabled();
    await userEvent.click(todos);
    expect(screen.getByRole("button", { name: "Criar projeto" })).toBeDisabled();
  });

  it("arquivo corrompido explica os formatos aceitos", async () => {
    h.lerPlanilha.mockRejectedValue(new Error("zip"));
    abrir();
    enviar("a.xlsx");
    expect(await screen.findByText(/Não deu para abrir essa planilha/)).toBeInTheDocument();
  });

  it("baixa o modelo, abre a escolha do arquivo e fecha", async () => {
    const clique = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "Modelo de planilha" }));
    expect(h.baixarCsv).toHaveBeenCalledWith("modelo-projetos.csv", expect.stringContaining("Projeto;Cliente"));
    await userEvent.click(screen.getByRole("button", { name: "Escolher arquivo" }));
    expect(clique).toHaveBeenCalled();
    clique.mockRestore();
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("falha geral avisa e mantém a lista", async () => {
    h.lerPlanilha.mockResolvedValue([CABECALHO, ["A", "Cliente"]]);
    h.resolve.mockReturnValue({ error: { message: "boom" } });
    abrir();
    enviar("a.csv");
    await userEvent.click(await screen.findByRole("button", { name: "Criar projeto" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    expect(h.rpc).not.toHaveBeenCalled();
    expect(screen.getByRole("checkbox", { name: "A" })).toBeInTheDocument();
  });

  it("projeto que falha depois de criado é desfeito e continua na lista", async () => {
    h.lerPlanilha.mockResolvedValue([CABECALHO, ["A", "", "", "", "Arquitetura"], ["B", ""]]);
    h.resolve.mockImplementation((q) =>
      q.table === "projeto_disciplinas" ? { error: { message: "boom" } } : { data: [], error: null }
    );
    abrir();
    enviar("a.csv");
    await userEvent.click(await screen.findByRole("button", { name: "Criar 2 projetos" }));
    await waitFor(() =>
      expect(h.toast.warning).toHaveBeenCalledWith("Projeto criado", { description: "Não entraram: A." })
    );
    expect(h.calls.some((c) => c.table === "projetos" && c.op === "delete")).toBe(true);
    expect(within(screen.getByRole("list")).getAllByRole("checkbox")).toHaveLength(1);
  });

  it("sem permissão de cadastrar cliente, o projeto entra e a pessoa fica sabendo", async () => {
    h.lerPlanilha.mockResolvedValue([CABECALHO, ["A", "Cliente Novo"]]);
    h.resolve.mockImplementation((q) =>
      q.table === "clientes" && q.op === "insert" ? { error: { message: "rls" } } : { data: [], error: null }
    );
    abrir();
    enviar("a.csv");
    await userEvent.click(await screen.findByRole("button", { name: "Criar projeto" }));
    await waitFor(() => expect(h.toast.warning).toHaveBeenCalled());
    expect(criados()[0].p_cliente_id).toBeNull();
  });

  it("quem não vê dinheiro não vê nem grava o valor", async () => {
    h.veValor = false;
    h.lerPlanilha.mockResolvedValue([CABECALHO, ["A", "", "", 48000]]);
    abrir();
    enviar("a.csv");
    await screen.findByText("1 projeto na planilha");
    expect(screen.queryByText(/48\.000/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Criar projeto" }));
    await waitFor(() => expect(criados()).toHaveLength(1));
    expect(criados()[0].p_valor_contrato).toBeNull();
  });

  it("planilha sem as colunas diz o que falta", async () => {
    h.lerPlanilha.mockResolvedValue([["x"]]);
    abrir();
    enviar("a.csv");
    expect(await screen.findByText(/Não achei as colunas/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Criar projeto" })).toBeDisabled();
  });
});

describe("proposta", () => {
  const lido = {
    nome: "Residência Seed",
    cliente: "Construtora Seed",
    local: null,
    area_m2: 320,
    valor: 48000,
    data_inicio: null,
    data_previsao: null,
    prazo_dias: 60,
    disciplinas: ["Arquitetura", "Estrutural"],
  };

  it("PDF vira um projeto editável, e o que a pessoa muda é o que fica gravado", async () => {
    h.invoke.mockResolvedValue({ data: { lido }, error: null });
    abrir();
    enviar("proposta.pdf", "application/pdf");
    const nome = await screen.findByLabelText("Nome do projeto");
    expect(h.invoke).toHaveBeenCalledWith("proposta-ler", {
      body: { mime_type: "application/pdf", arquivo_base64: btoa("x") },
    });
    await userEvent.clear(nome);
    expect(screen.getByRole("button", { name: "Criar projeto" })).toBeDisabled();
    await userEvent.type(nome, "Casa Seed");
    await userEvent.click(screen.getByRole("button", { name: "Tirar Estrutural" }));
    await userEvent.click(screen.getByRole("button", { name: "Criar projeto" }));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith("Projeto criado"));
    expect(criados()[0]).toMatchObject({ p_nome: "Casa Seed", p_cliente_id: "c1", p_valor_contrato: 48000 });
    expect(inseridos("projeto_disciplinas")).toHaveLength(1);
  });

  it("cliente, local, datas e valor corrigidos são os que valem", async () => {
    h.invoke.mockResolvedValue({ data: { lido: { ...lido, data_inicio: "2027-01-11" } }, error: null });
    abrir();
    enviar("proposta.pdf", "application/pdf");
    fireEvent.change(await screen.findByLabelText("Cliente"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Local"), { target: { value: "Campinas" } });
    fireEvent.change(screen.getByLabelText("Valor"), { target: { value: "1000000" } });
    for (const limpar of screen.getAllByRole("button", { name: /limpar/i })) fireEvent.click(limpar);
    await userEvent.click(screen.getByRole("button", { name: "Criar projeto" }));
    await waitFor(() => expect(criados()).toHaveLength(1));
    expect(criados()[0]).toMatchObject({ p_cliente_id: null, p_localizacao: "Campinas", p_valor_contrato: 10000 });
    expect(criados()[0].p_data_inicio).toBeUndefined();
    expect(criados()[0].p_data_previsao).toBeUndefined();
  });

  it("arquivo que não é proposta explica e deixa tentar outro", async () => {
    h.invoke.mockResolvedValue({ data: { lido: null }, error: null });
    abrir();
    enviar("nota.pdf", "application/pdf");
    expect(await screen.findByText(/Não parece uma proposta/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Outro arquivo" })).toBeEnabled();
  });
});
