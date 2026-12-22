import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));
import { PerguntarAoProjeto } from "./PerguntarAoProjeto";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const onFechar = vi.fn();
const montar = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <PerguntarAoProjeto projetoId="p" onFechar={onFechar} />
      </MemoryRouter>
    </QueryClientProvider>
  );
const nada = { resposta: null, citacoes: [], consultadas: 3, total: 3 };
beforeEach(() => {
  invoke.mockReset().mockResolvedValue({ data: nada, error: null });
  onFechar.mockReset();
});

describe("PerguntarAoProjeto", () => {
  it("responde com o trecho da fonte, avisa versão obsoleta e diz o que ficou de fora", async () => {
    invoke.mockResolvedValue({
      data: {
        resposta: "A R03 está em uso.",
        citacoes: [
          {
            tipo: "documento",
            id: "d",
            titulo: "EST-05 R02",
            data: "2026-12-03",
            obsoleta: true,
            trecho: "Revisão R02",
          },
          { tipo: "disciplina", id: "x", titulo: "Estrutural", data: null, obsoleta: false, trecho: "Em revisão" },
        ],
        consultadas: 40,
        total: 60,
      },
      error: null,
    });
    montar();
    expect(screen.getByRole("button", { name: "Perguntar" })).toBeDisabled();
    fireEvent.click(screen.getByRole("switch"));
    fireEvent.change(screen.getByLabelText("Sua pergunta"), { target: { value: " Qual revisão vale? " } });
    fireEvent.click(screen.getByRole("button", { name: "Perguntar" }));
    expect(await screen.findByText("A R03 está em uso.")).toBeInTheDocument();
    expect(invoke).toHaveBeenCalledWith("projeto-perguntar", {
      body: { projeto_id: "p", pergunta: "Qual revisão vale?", incluir_obsoletos: true },
    });
    expect(screen.getByText("Versão obsoleta. Não use em obra.")).toBeInTheDocument();
    expect(screen.getByText(/40 registros mais próximos da pergunta, de 60/)).toBeInTheDocument();
    const fonte = screen.getByRole("link", { name: "Documento: EST-05 R02" });
    expect(fonte).toHaveAttribute("href", "/projetos/p#documentos");
    fireEvent.click(fonte);
    expect(onFechar).toHaveBeenCalled();
  });

  it("sem registro que sustente, diz que não sabe em vez de responder", async () => {
    const { unmount } = montar();
    fireEvent.click(screen.getByRole("button", { name: "O que ficou decidido na última reunião?" }));
    expect(await screen.findByText("Não há registro que responda isso.")).toBeInTheDocument();
    expect(screen.getByText(/registre a decisão/)).toBeInTheDocument();
    unmount();
    invoke.mockResolvedValue({ data: { ...nada, consultadas: 0, total: 0 }, error: null });
    montar();
    fireEvent.click(screen.getByRole("button", { name: "O que ficou decidido na última reunião?" }));
    expect(await screen.findByText(/ainda não tem atas/)).toBeInTheDocument();
  });

  it("falha aparece na tela e a pergunta continua escrita", async () => {
    invoke.mockResolvedValue({ data: null, error: new Error("rede") });
    montar();
    fireEvent.click(screen.getByRole("button", { name: "O que ficou decidido na última reunião?" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Não consegui falar com a IA agora."));
    expect(screen.getByLabelText("Sua pergunta")).toHaveValue("O que ficou decidido na última reunião?");
  });
});
