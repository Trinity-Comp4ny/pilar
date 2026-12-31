import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ChainQuery, ChainResult } from "@/test/supabaseChain";
import type { Draft, DraftCampos } from "./useChat";

// Card genérico de cadastro pelo agente sem formulário próprio no app (categoria, proposta, marco...):
// campos obrigatórios barram antes do crédito, máscaras de documento/telefone/moeda, dicas
// *_nome viram o id da lista certa, e os estados criado/cancelado.

const h = vi.hoisted(() => ({
  resolve: (() => ({ data: [] })) as (q: ChainQuery) => ChainResult,
  calls: [] as ChainQuery[],
}));
vi.mock("@/integrations/supabase/client", async () => {
  const { createSupabaseFrom } = await import("@/test/supabaseChain");
  const chain = createSupabaseFrom((q) => h.resolve(q));
  h.calls = chain.calls;
  return { supabase: { from: chain.from } };
});
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};

import { SimpleEntityCard, type EntidadeSimples } from "./SimpleEntityCard";

const onConfirmar = vi.fn();
const onCancelar = vi.fn();
const onDesfazer = vi.fn();

function montar(entidade: EntidadeSimples, campos: DraftCampos | Record<string, unknown>, over: Partial<Draft> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const draft: Draft = {
    runId: "r1",
    entidade,
    campos: campos as DraftCampos,
    custoCreditos: 1,
    status: "pendente",
    ...over,
  };
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <SimpleEntityCard
          index={0}
          draft={draft}
          entidade={entidade}
          onConfirmar={onConfirmar}
          onCancelar={onCancelar}
          onDesfazer={onDesfazer}
        />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  h.calls.length = 0;
  h.resolve = (q) => {
    if (q.table === "clientes") return { data: [{ id: "cli-1", nome: "Lima Construtora" }] };
    if (q.table === "leads") return { data: [{ id: "lead-1", nome: "Casa Ribeiro" }] };
    if (q.table === "projetos") return { data: [{ id: "proj-1", nome: "Residência Lima" }] };
    return { data: [] };
  };
  onConfirmar.mockResolvedValue("x1");
  onCancelar.mockResolvedValue(undefined);
  onDesfazer.mockResolvedValue(undefined);
});

describe("SimpleEntityCard", () => {
  it("centro de custo: obrigatório barra; cria; falha mostra o motivo", async () => {
    const user = userEvent.setup();
    montar("centro_custo", {});
    await user.click(screen.getByRole("button", { name: /Criar centro de custo/ }));
    expect(toast.error).toHaveBeenCalledWith("Preencha: Nome");
    await user.type(screen.getByLabelText(/^Nome/), "Obra");
    onConfirmar.mockRejectedValueOnce(new Error("Código já usado"));
    await user.click(screen.getByRole("button", { name: /Criar centro de custo/ }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Não foi possível criar", { description: "Código já usado" })
    );
    // Sem lista de origem: não consulta o banco.
    expect(h.calls).toHaveLength(0);
  });

  it("marco: valor em reais com máscara", async () => {
    const user = userEvent.setup();
    montar("marco", { nome: "Entrega", projeto_nome: "Lima", valor: 5000 });
    const valor = screen.getByLabelText(/^Valor/) as HTMLInputElement;
    expect(valor.value).toMatch(/^R\$\s5\.000,00$/);
    await user.type(valor, "0");
    await screen.findByText("Residência Lima");
    await user.click(screen.getByRole("button", { name: /Criar marco/ }));
    await waitFor(() => expect(onConfirmar.mock.calls[0][2]).toMatchObject({ valor: 50000, projeto_id: "proj-1" }));
  });

  it("proposta: resolve cliente e lead pelas dicas e lê só os não excluídos", async () => {
    const user = userEvent.setup();
    montar("proposta", { titulo: "Projeto casa", cliente_nome: "lima", lead_nome: "Casa Ribeiro Fase 2" });
    await waitFor(() => expect(h.calls.length).toBe(2));
    expect(h.calls.map((c) => c.table).sort()).toEqual(["clientes", "leads"]);
    expect(h.calls[0].filters).toContainEqual(["is", "deleted_at", null]);
    await user.type(screen.getByLabelText("Prazo (dias)"), "45");
    await user.type(screen.getByLabelText("Observação"), "Inclui aprovação");
    // As dicas viram a opção selecionada nos selects.
    expect(await screen.findByText("Lima Construtora")).toBeInTheDocument();
    expect(screen.getByText("Casa Ribeiro")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Criar proposta/ }));
    await waitFor(() => expect(onConfirmar).toHaveBeenCalledTimes(1));
    expect(onConfirmar.mock.calls[0][2]).toMatchObject({
      cliente_id: "cli-1",
      lead_id: "lead-1",
      prazo_estimado_dias: 45,
      observacao: "Inclui aprovação",
    });
  });

  it("marco: projeto obrigatório sem dica que case barra a criação", async () => {
    const user = userEvent.setup();
    montar("marco", { nome: "Entrega 1", valor: 1000, projeto_nome: "não existe" });
    await waitFor(() => expect(h.calls.length).toBe(1));
    await user.click(screen.getByRole("button", { name: /Criar marco/ }));
    expect(toast.error).toHaveBeenCalledWith("Preencha: Projeto");
  });

  it("disciplina: escolhe projeto e prioridade nos selects", async () => {
    const user = userEvent.setup();
    montar("disciplina", { nome: "Elétrica" });
    await waitFor(() => expect(h.calls.length).toBe(1));
    await user.click(screen.getByLabelText(/^Projeto/));
    await user.click(await screen.findByRole("option", { name: "Residência Lima" }));
    await user.click(screen.getByLabelText("Prioridade"));
    await user.click(await screen.findByRole("option", { name: "Alta" }));
    await user.click(screen.getByRole("button", { name: /Adicionar disciplina/ }));
    await waitFor(() => expect(onConfirmar).toHaveBeenCalled());
    expect(onConfirmar.mock.calls[0][2]).toMatchObject({ projeto_id: "proj-1", prioridade: "Alta", nome: "Elétrica" });
  });

  it("cancelar chama o descarte", async () => {
    const user = userEvent.setup();
    montar("centro_custo", { nome: "Obra" });
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancelar).toHaveBeenCalledWith("r1");
  });

  it("criado concorda com o gênero do título", () => {
    montar("categoria", { nome: "Viagens" }, { status: "criado", entityId: "cat-1" });
    expect(screen.getByText("Nova categoria criada")).toBeInTheDocument();
  });

  it("criado: link para a área e desfazer; falha ao desfazer avisa", async () => {
    const user = userEvent.setup();
    montar("proposta", { titulo: "Casa" }, { status: "criado", entityId: "cli-9" });
    expect(screen.getByText("Nova proposta criada")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ver/ })).toHaveAttribute("href", "/documentos");
    await user.click(screen.getByRole("button", { name: /Desfazer/ }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Desfeito"));
    expect(onDesfazer).toHaveBeenCalledWith("r1", "proposta", "cli-9");
    onDesfazer.mockRejectedValueOnce(new Error("x"));
    await user.click(screen.getByRole("button", { name: /Desfazer/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Não foi possível desfazer"));
  });

  it("criado sem id avisa em vez de ficar mudo", async () => {
    const user = userEvent.setup();
    montar("proposta", {}, { status: "criado" });
    await user.click(screen.getByRole("button", { name: /Desfazer/ }));
    expect(onDesfazer).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Não foi possível desfazer", {
      description: "Exclua pela tela correspondente.",
    });
  });

  it("cancelado distingue rascunho descartado de criação desfeita", () => {
    const { unmount } = montar("marco", {}, { status: "cancelado" });
    expect(screen.getByText("Rascunho descartado.")).toBeInTheDocument();
    expect(h.calls).toHaveLength(0);
    unmount();
    montar("marco", {}, { status: "cancelado", desfeito: true });
    expect(screen.getByText("Criação desfeita.")).toBeInTheDocument();
  });
});
