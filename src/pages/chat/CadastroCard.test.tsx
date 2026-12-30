import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CadastroCard } from "./CadastroCard";

const m = vi.hoisted(() => ({ run: {} as unknown, invoke: vi.fn(), rpc: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: m.run, error: null }) }) }) }),
    functions: { invoke: m.invoke },
    rpc: m.rpc,
  },
}));

const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CadastroCard runId="run-1" />
    </QueryClientProvider>
  );

const mudanca = {
  acao: "diario_editar",
  titulo: "2026-12-29",
  antes: { clima: "nublado" },
  depois: { clima: "chuva_forte" },
  nomes: {},
};

beforeEach(() => {
  m.invoke.mockReset().mockResolvedValue({ data: { status: "executed" }, error: null });
  m.rpc.mockReset().mockResolvedValue({ error: null });
});

describe("CadastroCard", () => {
  it("mostra o antes e o depois e só grava com o sim", async () => {
    m.run = { status: "pending_review", result: mudanca };
    abrir();
    expect(await screen.findByText("Alterar diário de obra")).toBeInTheDocument();
    expect(screen.getByText("nublado")).toBeInTheDocument();
    expect(screen.getByText(/chuva forte/)).toBeInTheDocument();
    expect(m.invoke).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(m.invoke).toHaveBeenCalledWith("ai-chat", { body: { confirmacao: { runId: "run-1", aprovar: true } } });
  });

  it("mostra o nome no lugar do id", async () => {
    m.run = {
      status: "pending_review",
      result: {
        acao: "material_criar",
        antes: null,
        depois: { obra_id: "3e800000-0000-4000-8000-000000000071", nome: "Cimento" },
        nomes: { obra_id: "Obra Casa" },
      },
    };
    abrir();
    expect(await screen.findByText("Obra Casa")).toBeInTheDocument();
    expect(screen.queryByText(/3e800000/)).not.toBeInTheDocument();
  });

  it("tarefa: mostra projeto e responsável, sem id, e desfaz pelo motor de tarefa", async () => {
    m.run = {
      status: "executed",
      agent_type: "mcp_tarefa_edicao",
      result: {
        acao: "criar",
        projeto: "Casa A",
        antes: null,
        depois: {
          titulo: "Revisar planta",
          responsavel_id: "3e800000-0000-4000-8000-000000000071",
          responsavel: "Ana",
        },
      },
    };
    abrir();
    expect(await screen.findByText("Criar tarefa")).toBeInTheDocument();
    expect(screen.getByText("Casa A")).toBeInTheDocument();
    expect(screen.getByText("Ana")).toBeInTheDocument();
    expect(screen.queryByText(/3e800000/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    expect(m.rpc).toHaveBeenCalledWith("mcp_tarefa_edicao_desfazer", { p_run_id: "run-1" });
  });

  it("depois de feito, oferece desfazer", async () => {
    m.run = { status: "executed", result: mudanca };
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Desfazer" }));
    expect(m.rpc).toHaveBeenCalledWith("mcp_acao_desfazer", { p_run_id: "run-1" });
    expect(screen.queryByRole("button", { name: "Confirmar" })).not.toBeInTheDocument();
  });
});
