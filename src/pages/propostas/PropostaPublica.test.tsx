import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Link, MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PropostaPublica from "./PropostaPublica";

const track = vi.hoisted(() => vi.fn());
vi.mock("@/lib/analytics", () => ({ analytics: { track } }));
const invoke = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));
const token = "00000000-0000-4000-8000-000000000001";
const outroToken = "00000000-0000-4000-8000-000000000002";
const dados = {
  empresa: "Escritório",
  numero: 2,
  pdf: "https://example.test/v2.pdf",
  aceita_em: null,
  estado: "disponivel",
};
function abrir() {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/proposta-compartilhada#${token}`]}>
        <Link to={`/proposta-compartilhada#${outroToken}`}>Abrir outra versão</Link>
        <PropostaPublica />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("PropostaPublica", () => {
  beforeEach(() => {
    invoke.mockReset();
    track.mockClear();
  });

  it("abre o PDF exato e confirma o aceite da versão do link", async () => {
    invoke.mockResolvedValueOnce({ data: dados, error: null });
    invoke.mockResolvedValueOnce({
      data: { ...dados, estado: "aceita", aceita_em: "2026-11-19T12:00:00Z" },
      error: null,
    });
    abrir();
    expect(await screen.findByRole("link", { name: "Baixar PDF da V2" })).toHaveAttribute("href", dados.pdf);
    fireEvent.click(screen.getByRole("button", { name: "Aceitar proposta" }));
    expect(invoke).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    fireEvent.click(screen.getByRole("button", { name: "Aceitar proposta" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar aceite" }));
    expect(await screen.findByText(/Proposta aceita em/)).toBeInTheDocument();
    expect(invoke).toHaveBeenNthCalledWith(1, "proposta-link", { body: { token, acao: "abrir" } });
    expect(invoke).toHaveBeenNthCalledWith(2, "proposta-link", { body: { token, acao: "aceitar" } });
    expect(track.mock.calls).toEqual([["proposta_link_aberto"], ["proposta_link_aceito"]]);
  });

  it("pede nova confirmação ao navegar para outra versão", async () => {
    invoke.mockResolvedValueOnce({ data: dados, error: null });
    invoke.mockResolvedValueOnce({ data: { ...dados, numero: 3 }, error: null });
    abrir();

    fireEvent.click(await screen.findByRole("button", { name: "Aceitar proposta" }));
    expect(screen.getByRole("button", { name: "Confirmar aceite" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Abrir outra versão" }));

    expect(await screen.findByText("Proposta comercial · V3")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar aceite" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Aceitar proposta" })).toBeInTheDocument();
    expect(invoke).toHaveBeenNthCalledWith(2, "proposta-link", { body: { token: outroToken, acao: "abrir" } });
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it("atualiza o PDF depois de um aceite com PDF temporariamente indisponível", async () => {
    const aceita = { ...dados, estado: "aceita", aceita_em: "2026-11-19T12:00:00Z" };
    invoke
      .mockResolvedValueOnce({ data: dados, error: null })
      .mockResolvedValueOnce({ data: { ...aceita, pdf: null }, error: null })
      .mockResolvedValueOnce({ data: aceita, error: null });

    abrir();
    fireEvent.click(await screen.findByRole("button", { name: "Aceitar proposta" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar aceite" }));
    fireEvent.click(await screen.findByRole("button", { name: "Tentar carregar o PDF" }));

    expect(await screen.findByRole("link", { name: "Baixar PDF da V2" })).toHaveAttribute("href", dados.pdf);
    expect(screen.getByText(/Proposta aceita em/)).toBeInTheDocument();
    expect(invoke).toHaveBeenNthCalledWith(3, "proposta-link", { body: { token, acao: "abrir" } });
  });

  it.each(["substituida", "expirada", "encerrada"])("mostra PDF da versão %s sem oferecer aceite", async (estado) => {
    invoke.mockResolvedValue({ data: { ...dados, estado }, error: null });
    abrir();
    expect(await screen.findByText("Proposta comercial · V2")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aceitar proposta" })).not.toBeInTheDocument();
  });

  it("mostra o escopo, o prazo e as parcelas da proposta", async () => {
    invoke.mockResolvedValue({
      data: {
        ...dados,
        titulo: "Residencial Vale Verde",
        codigo: "PRP-12",
        cliente: "Incorporadora Vale Verde",
        valor: 48000,
        prazo_dias: 75,
        validade: "2026-12-10",
        disciplinas: [
          {
            disciplina: "Arquitetônico",
            entregaveis: "Anteprojeto",
            prazo_dias: 25,
            revisoes: 2,
            valor: 16800,
            parcela_pct: 35,
          },
          { disciplina: "Estrutural", entregaveis: null, prazo_dias: 20, revisoes: 1, valor: 12000, parcela_pct: 25 },
        ],
      },
      error: null,
    });
    abrir();
    expect(await screen.findByRole("heading", { name: "Residencial Vale Verde" })).toBeInTheDocument();
    expect(screen.getByText("Para Incorporadora Vale Verde")).toBeInTheDocument();
    expect(screen.getByText("75 dias úteis")).toBeInTheDocument();
    expect(screen.getByText("2 parcelas")).toBeInTheDocument();
    expect(screen.getByText("Anteprojeto · 25 dias · 2 revisões")).toBeInTheDocument();
    expect(screen.getByText("20 dias · 1 revisão")).toBeInTheDocument();
  });

  it("envia o pedido de ajuste com a mensagem e mostra a confirmação", async () => {
    invoke.mockResolvedValueOnce({ data: dados, error: null });
    invoke.mockResolvedValueOnce({ data: { ...dados, ajuste_pedido_em: "2026-12-15T12:00:00Z" }, error: null });
    abrir();
    fireEvent.click(await screen.findByRole("button", { name: "Pedir ajuste" }));
    const enviar = screen.getByRole("button", { name: "Enviar pedido" });
    expect(enviar).toBeDisabled();
    fireEvent.change(screen.getByLabelText("O que precisa mudar"), { target: { value: "  Reduzir o prazo  " } });
    fireEvent.click(enviar);
    expect(await screen.findByText(/Pedido de ajuste enviado em/)).toBeInTheDocument();
    expect(invoke).toHaveBeenNthCalledWith(2, "proposta-link", {
      body: { token, acao: "ajuste", mensagem: "Reduzir o prazo" },
    });
    expect(track).toHaveBeenCalledWith("proposta_link_ajuste_pedido");
  });

  it("exibe o estado indisponível para link inexistente", async () => {
    invoke.mockResolvedValue({ data: null, error: new Error("indisponível") });
    abrir();
    expect(await screen.findByText(/Peça o link ao escritório/)).toBeInTheDocument();
  });
});
