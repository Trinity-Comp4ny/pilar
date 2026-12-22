import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { invoke, dados } = vi.hoisted(() => ({
  invoke: vi.fn(),
  dados: { lead: null as unknown, atividades: null as unknown },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke },
    from: (tabela: string) => {
      const cadeia: Record<string, unknown> = {};
      for (const m of ["select", "eq", "order"]) cadeia[m] = () => cadeia;
      cadeia.maybeSingle = async () => dados.lead;
      cadeia.limit = async () => (tabela === "lead_atividades" ? dados.atividades : null);
      return cadeia;
    },
  },
}));
vi.mock("@/lib/analytics", () => ({ analytics: { track: vi.fn() } }));
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
);

import { RascunhoEscopoDialog } from "./RascunhoEscopoDialog";

const onUsar = vi.fn();
const abrir = (leadId: string | null = null) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RascunhoEscopoDialog leadId={leadId} fluxoId="f1" onFechar={vi.fn()} onUsar={onUsar} />
    </QueryClientProvider>
  );
const campo = () => screen.getByLabelText("O que o cliente pediu");
const resposta = {
  local: "Campinas, Cambuí",
  area_m2: 180,
  itens: [
    { nome: "Elétrica", entregaveis: ["Unifilar"], trecho: "precisa do elétrico" },
    { nome: "Estrutural", entregaveis: [], trecho: "e do estrutural" },
  ],
  perguntas: ["O terreno já tem sondagem?"],
};

beforeEach(() => {
  vi.clearAllMocks();
  dados.lead = { data: { notas: "Casa de dois andares" }, error: null };
  dados.atividades = { data: [{ texto: "Ligação nova" }, { texto: "Visita antiga" }], error: null };
});

describe("Escopo pelo briefing", () => {
  it("traz as anotações do lead em ordem e só lê quando a pessoa manda", async () => {
    abrir("l1");
    expect(await screen.findByLabelText("O que o cliente pediu")).toHaveValue(
      "Casa de dois andares\n\nVisita antiga\n\nLigação nova"
    );
    expect(invoke).not.toHaveBeenCalled();
  });

  it("mostra trecho e perguntas, e leva só os itens marcados", async () => {
    invoke.mockResolvedValue({ data: resposta, error: null });
    abrir();
    expect(screen.getByRole("button", { name: "Ler briefing" })).toBeDisabled();
    await userEvent.type(campo(), "precisa do elétrico e do estrutural");
    await userEvent.click(screen.getByRole("button", { name: "Ler briefing" }));
    expect(await screen.findByText("O terreno já tem sondagem?")).toBeInTheDocument();
    expect(invoke).toHaveBeenCalledWith("proposta-rascunho", {
      body: { briefing: "precisa do elétrico e do estrutural", fluxo_id: "f1" },
    });
    await userEvent.click(screen.getByRole("checkbox", { name: /Estrutural/ }));
    await userEvent.click(screen.getByRole("button", { name: "Usar 1 no escopo" }));
    expect(onUsar).toHaveBeenCalledWith([resposta.itens[0]], resposta);
  });

  it("mudar o texto descarta a leitura anterior", async () => {
    invoke.mockResolvedValue({ data: resposta, error: null });
    abrir();
    await userEvent.type(campo(), "precisa do elétrico e do estrutural");
    await userEvent.click(screen.getByRole("button", { name: "Ler briefing" }));
    await screen.findByText("Itens encontrados");
    await userEvent.type(campo(), "!");
    expect(screen.queryByText("Itens encontrados")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ler briefing" })).toBeEnabled();
  });

  it("sem serviço no texto diz isso, e falha da IA aparece na tela", async () => {
    invoke.mockResolvedValueOnce({ data: { local: null, area_m2: null, itens: [], perguntas: [] }, error: null });
    abrir();
    await userEvent.type(campo(), "bom dia, tudo certo por aí?");
    await userEvent.click(screen.getByRole("button", { name: "Ler briefing" }));
    expect(await screen.findByText(/Não achei nenhum serviço/)).toBeInTheDocument();
    invoke.mockResolvedValueOnce({ data: null, error: new Error("x") });
    await userEvent.click(screen.getByRole("button", { name: "Ler briefing" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("se as anotações do lead não carregam, ainda dá para colar o texto", async () => {
    dados.lead = { data: null, error: { message: "x" } };
    abrir("l1");
    expect(await screen.findByText(/Não consegui buscar as anotações/)).toBeInTheDocument();
    expect(campo()).toBeEnabled();
  });
});
