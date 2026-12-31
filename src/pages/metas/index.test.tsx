import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ChainQuery, ChainResult } from "@/test/supabaseChain";
import type { MetaRow } from "@/lib/metas";
import MetasPage from "./index";

/**
 * Página de Metas: grade única (Empresa primeiro), filtro por pessoa e situação,
 * falha do cálculo de progresso e exclusão com confirmação.
 */

const h = vi.hoisted(() => ({
  resolve: vi.fn<(q: ChainQuery) => ChainResult>(),
  rpc: vi.fn(),
  calls: [] as ChainQuery[],
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", async () => {
  const { createSupabaseFrom } = await import("@/test/supabaseChain");
  const chain = createSupabaseFrom((q) => h.resolve(q));
  h.calls = chain.calls;
  return { supabase: { from: chain.from, rpc: h.rpc } };
});
vi.mock("@/lib/supabaseQueries", () => ({
  fetchPessoasLookup: async () => [
    { id: "p1", nome: "Rita Alves" },
    { id: "p2", nome: "Bruno Melo" },
  ],
}));
vi.mock("sonner", () => ({ toast: { error: h.toastError, success: h.toastSuccess } }));
vi.mock("./components/MetaFormDialog", () => ({
  MetaFormDialog: ({ open, meta }: { open: boolean; meta?: MetaRow | null }) =>
    open ? (
      <div role="dialog" aria-label="Formulário de meta">
        {meta?.nome ?? "meta nova"}
      </div>
    ) : null,
}));
vi.mock("@/components/PilarPage", () => ({
  PilarPage: ({
    title,
    toolbar,
    primaryAction,
    children,
  }: {
    title: string;
    toolbar?: ReactNode;
    primaryAction?: { label: string; onClick: () => void };
    children: ReactNode;
  }) => (
    <main>
      <h1>{title}</h1>
      <button type="button" onClick={primaryAction?.onClick}>
        {primaryAction?.label}
      </button>
      {toolbar}
      {children}
    </main>
  ),
}));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const meta = (m: Partial<MetaRow> & Pick<MetaRow, "id" | "nome">): MetaRow => ({
  alvo: 10,
  atual: 0,
  prazo: null,
  categoria: null,
  pessoa_id: null,
  descricao: null,
  unidade: "quantity",
  unidade_rotulo: null,
  indicador: null,
  periodo_inicio: null,
  recorrencia: "nenhuma",
  created_at: "2026-01-01T00:00:00Z",
  ...m,
});

const METAS: MetaRow[] = [
  meta({ id: "m1", nome: "Faturar o ano", atual: 10 }), // empresa, concluída
  meta({ id: "m2", nome: "Entregar pranchas", pessoa_id: "p1", atual: 5, prazo: "2020-01-01" }), // atrasada
  meta({ id: "m3", nome: "Lucro do mês", pessoa_id: "p2", indicador: "lucro", unidade: "currency" }), // restrita
  meta({ id: "m4", nome: "Meta órfã", pessoa_id: "px", atual: 2 }),
];

function renderPagina() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MetasPage />
    </QueryClientProvider>
  );
  return { user: userEvent.setup() };
}

const nomes = () => screen.getAllByRole("article").map((a) => a.getAttribute("aria-label"));

async function acaoDoCartao(user: ReturnType<typeof userEvent.setup>, nome: string, acao: string) {
  await user.click(await screen.findByRole("button", { name: `Mais ações de ${nome}` }));
  await user.click(screen.getByRole("menuitem", { name: acao }));
}

beforeEach(() => {
  vi.clearAllMocks();
  h.calls.length = 0;
  h.resolve.mockImplementation((q) => (q.table === "metas" && q.op === "select" ? { data: METAS } : { data: null }));
  h.rpc.mockResolvedValue({ data: [{ meta_id: "m3", atual: null, restrito: true }], error: null });
});

describe("MetasPage", () => {
  it("sem metas mostra o vazio, sem filtros, e as duas ações abrem o formulário novo", async () => {
    h.resolve.mockReturnValue({ data: [] });
    const { user } = renderPagina();
    expect(await screen.findByText("Nenhuma meta cadastrada")).toBeInTheDocument();
    expect(document.title).toContain("Metas");
    expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
    for (const botao of screen.getAllByRole("button", { name: "Nova meta" })) {
      await user.click(botao);
      expect(screen.getByRole("dialog")).toHaveTextContent("meta nova");
    }
  });

  it("falha ao carregar avisa e tenta de novo, em vez de dizer que não há metas", async () => {
    h.resolve.mockReturnValue({ error: { message: "timeout" } });
    const { user } = renderPagina();
    expect(await screen.findByText("Não foi possível carregar as metas")).toBeInTheDocument();
    h.resolve.mockReturnValue({ data: METAS });
    await user.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByRole("article", { name: "Faturar o ano" })).toBeInTheDocument();
  });

  it("lista a empresa primeiro, depois por pessoa, e identifica pessoa removida", async () => {
    renderPagina();
    await screen.findByText(/Bruno Melo/);
    expect(nomes()).toEqual(["Faturar o ano", "Lucro do mês", "Meta órfã", "Entregar pranchas"]);
    expect(screen.getByText("Pessoa removida")).toBeInTheDocument();
    expect(await screen.findByText("Sem acesso ao valor")).toBeInTheDocument();
  });

  it("falha no cálculo de progresso avisa e cai no valor salvo", async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: "timeout" } });
    renderPagina();
    expect(await screen.findByText(/Não foi possível calcular o progresso agora/)).toBeInTheDocument();
    expect(screen.queryByText("Sem acesso ao valor")).not.toBeInTheDocument();
  });

  it("filtra por situação e por pessoa, e limpa", async () => {
    const { user } = renderPagina();
    await screen.findByRole("article", { name: "Faturar o ano" });
    await user.click(screen.getByRole("button", { name: "Situação" }));
    await user.click(await screen.findByRole("option", { name: "Atrasada" }));
    expect(nomes()).toEqual(["Entregar pranchas"]);
    await user.click(screen.getByRole("button", { name: "Para quem" }));
    await user.click(await screen.findByRole("option", { name: "Empresa" }));
    expect(screen.getByText("Nenhuma meta com esses filtros.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Limpar\s*\(2\)/ }));
    expect(nomes()).toHaveLength(4);
  });

  it("editar abre o formulário com a meta escolhida", async () => {
    const { user } = renderPagina();
    await acaoDoCartao(user, "Faturar o ano", "Editar");
    expect(screen.getByRole("dialog")).toHaveTextContent("Faturar o ano");
  });

  it("excluir confirma, apaga pelo id e avisa", async () => {
    const { user } = renderPagina();
    await acaoDoCartao(user, "Faturar o ano", "Excluir");
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(h.toastSuccess).toHaveBeenCalledWith("Meta excluída"));
    const del = h.calls.find((c) => c.table === "metas" && c.op === "delete")!;
    expect(del.filters).toContainEqual(["eq", "id", "m1"]);
  });

  it("erro ao excluir avisa e não confirma a exclusão", async () => {
    h.resolve.mockImplementation((q) =>
      q.op === "delete" ? { error: { message: "permission denied" } } : { data: METAS }
    );
    const { user } = renderPagina();
    await acaoDoCartao(user, "Faturar o ano", "Excluir");
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Excluir" }));
    await waitFor(() =>
      expect(h.toastError).toHaveBeenCalledWith("Não foi possível excluir a meta", expect.any(Object))
    );
    expect(h.toastSuccess).not.toHaveBeenCalled();
  });
});
