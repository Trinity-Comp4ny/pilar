import { type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fake } from "@/pages/obras/testing/supabaseFake";

// SPEC 218: a cobrança é comparada com o diário e só a aprovação lança a despesa.

vi.mock("@/hooks/useCadastroRapido", () => ({ useCadastroRapido: () => undefined }));
vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/pages/obras/testing/supabaseFake")).fake.supabase,
}));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { MedicoesEmpreiteiro } from "./MedicoesEmpreiteiro";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => {};

const base = { obra_frente_id: null, quantidade_aprovada: null, quantidade_diario: null, lancamento_id: null };
const reboco = {
  ...base,
  id: "m1",
  fornecedor_id: "f1",
  servico: "Reboco interno",
  unidade: "m²",
  medido_ate: "2026-12-20",
  quantidade_cobrada: 80,
  valor_unitario: 25,
};
const forro = { ...reboco, id: "m2", servico: "Forro", quantidade_cobrada: 10 };
const contrapiso = {
  ...reboco,
  id: "m3",
  servico: "Contrapiso",
  quantidade_cobrada: 42,
  quantidade_aprovada: 38,
  lancamento_id: "l3",
};
const diario = [{ item: "Reboco interno", unidade: "m²", quantidade: 62, obra_rdo: { data: "2026-12-18" } }];

function responder(medicoes: unknown[], erros: Record<string, unknown> = {}) {
  fake.responder((c) => {
    if (erros[`${c.tabela}.${c.op}`]) return { data: null, error: erros[`${c.tabela}.${c.op}`] };
    if (c.op !== "select") return { data: { id: "ok" }, error: null };
    if (c.tabela === "obra_medicao_empreiteiro") return { data: medicoes, error: null };
    if (c.tabela === "obra_rdo_medicao") return { data: diario, error: null };
    return undefined;
  });
}

function montar(canEdit = true) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return render(
    <MedicoesEmpreiteiro
      obraId="obra-1"
      canEdit={canEdit}
      fornecedores={[{ id: "f1", nome: "Empreiteira Silva" }]}
      etapas={[]}
    />,
    { wrapper }
  );
}

describe("MedicoesEmpreiteiro", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fake.reset();
    responder([reboco, forro, contrapiso]);
  });

  it("diz a diferença, o que o diário não mediu e o que já foi aprovado", async () => {
    montar();
    expect(await screen.findByText(/O diário mostra 62 m²: 18 a mais/)).toBeInTheDocument();
    expect(screen.getByText("Sem medição no diário")).toBeInTheDocument();
    expect(within(screen.getByLabelText("Medições aprovadas")).getByText(/cobrou 42 m²/)).toBeInTheDocument();
  });

  it("aprovar sugere o que o diário mostra e chama a função do banco", async () => {
    montar();
    fireEvent.click((await screen.findAllByRole("button", { name: "Conferir" }))[0]);
    expect(screen.getByText("Cobrou 18 m² a mais do que o diário mostra.")).toBeInTheDocument();
    expect(screen.getByLabelText("Quantidade a pagar (m²)")).toHaveValue("62");
    fireEvent.click(screen.getByLabelText("Segurar do portal"));
    fireEvent.click(screen.getByRole("button", { name: "Aprovar e lançar despesa" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(fake.supabase.rpc).toHaveBeenCalledWith(
      "rpc_obra_medicao_aprovar",
      expect.objectContaining({ p_id: "m1", p_quantidade: 62, p_pago_por: "cliente", p_confirmada_portal: false })
    );
  });

  it("falha na aprovação mantém a janela aberta e avisa", async () => {
    fake.supabase.rpc.mockResolvedValueOnce({ data: null, error: new Error("x") });
    montar();
    fireEvent.click((await screen.findAllByRole("button", { name: "Conferir" }))[0]);
    fireEvent.click(screen.getByRole("button", { name: "Aprovar e lançar despesa" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Não foi possível aprovar", expect.anything()));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("registra uma cobrança escolhendo o serviço do diário", async () => {
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Nova medição" }));
    fireEvent.click(screen.getByRole("button", { name: "Registrar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Preencha empreiteiro");
    fireEvent.click(screen.getByRole("combobox", { name: "Empreiteiro" }));
    fireEvent.click(await screen.findByRole("option", { name: "Empreiteira Silva" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Serviço" }));
    fireEvent.click(await screen.findByRole("option", { name: "Reboco interno (m²)" }));
    expect(screen.getByLabelText("Unidade")).toHaveValue("m²");
    fireEvent.change(screen.getByLabelText("Quantidade cobrada"), { target: { value: "70,5" } });
    fireEvent.change(screen.getByLabelText("Valor por unidade"), { target: { value: "2500" } });
    expect(screen.getByText("Cobrou 8,5 m² a mais do que o diário mostra.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Registrar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Medição registrada"));
    expect(fake.chamadas.find((c) => c.op === "insert")?.payload).toMatchObject({
      obra_id: "obra-1",
      fornecedor_id: "f1",
      servico: "Reboco interno",
      unidade: "m²",
      quantidade_cobrada: 70.5,
      valor_unitario: 25,
    });
  });

  it("edita uma cobrança pendente e avisa quando não salva", async () => {
    responder([forro], { "obra_medicao_empreiteiro.update": new Error("x") });
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Editar medição de Forro" }));
    expect(screen.getByLabelText("Quantidade cobrada")).toHaveValue("10");
    expect(screen.getByText(/O diário não tem medição deste serviço/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(fake.chamadas.find((c) => c.op === "update")?.payload).not.toHaveProperty("obra_id");
  });

  it("excluir a pendente apaga a cobrança; desfazer a aprovada exclui a despesa", async () => {
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Excluir medição de Forro" }));
    fireEvent.click(await screen.findByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(fake.chamadas.some((c) => c.op === "delete")).toBe(true));
    await waitFor(() => expect(screen.queryByText("Excluir medição?")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Desfazer aprovação de Contrapiso" }));
    fireEvent.click(await screen.findByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(fake.supabase.rpc).toHaveBeenCalledWith("rpc_obra_despesa_excluir", { p_id: "l3" }));
  });

  it("avisa quando não exclui", async () => {
    responder([forro], { "obra_medicao_empreiteiro.delete": new Error("x") });
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Excluir medição de Forro" }));
    fireEvent.click(await screen.findByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Não foi possível excluir", expect.anything()));
  });

  it("mostra três aprovadas e abre o resto", async () => {
    responder([1, 2, 3, 4].map((n) => ({ ...contrapiso, id: `a${n}`, lancamento_id: `l${n}` })));
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Ver todas (4)" }));
    expect(within(screen.getByLabelText("Medições aprovadas")).getAllByRole("listitem")).toHaveLength(4);
  });

  it("só leitura: vê, mas não mexe; e sem medição não ocupa a tela", async () => {
    const { unmount } = montar(false);
    expect(await screen.findByText(/18 a mais/)).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
    unmount();
    responder([]);
    const { container } = montar(false);
    await waitFor(() => expect(fake.chamadas.length).toBeGreaterThan(3));
    expect(container).toBeEmptyDOMElement();
  });

  it("falha ao carregar o diário não vira 'sem medição'", async () => {
    responder([reboco], { "obra_rdo_medicao.select": new Error("x") });
    montar();
    expect(await screen.findByText("Não foi possível carregar as medições.")).toBeInTheDocument();
    responder([reboco]);
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText(/18 a mais/)).toBeInTheDocument();
  });
});
