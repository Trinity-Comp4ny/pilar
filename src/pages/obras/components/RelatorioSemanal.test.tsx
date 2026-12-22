import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake } from "@/pages/obras/testing/supabaseFake";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/pages/obras/testing/supabaseFake")).fake.supabase,
}));

import { RelatorioSemanal } from "./RelatorioSemanal";

const enviado = (id: string, extra: object = {}) => ({
  id,
  texto: `Semana ${id}\n\nLaje pronta`,
  publicada_em: "2026-12-14T19:00:00Z",
  publicada_por_nome: "Ana",
  retirada_em: null,
  vista_em: null,
  ...extra,
});
let linhas: object[] = [];

const montar = (noPortal = true) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RelatorioSemanal obraId="o-1" noPortal={noPortal} />
    </QueryClientProvider>
  );
const campo = () => screen.findByLabelText<HTMLTextAreaElement>("Texto do relatório");

beforeEach(() => {
  vi.clearAllMocks();
  linhas = [];
  fake.reset();
  fake.responder((c) => (c.tabela === "projeto_atualizacoes" ? { data: linhas, error: null } : undefined));
  fake.rpc.mockResolvedValue({ data: "id", error: null });
});

describe("RelatorioSemanal", () => {
  it("envia ao portal o texto que a pessoa deixou", async () => {
    montar();
    expect((await campo()).value).toMatch(/^Semana de/);
    fireEvent.change(await campo(), { target: { value: "Tudo certo" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar ao cliente" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Relatório enviado ao portal"));
    expect(fake.rpc).toHaveBeenCalledWith("obra_relatorio_salvar", {
      p_obra: "o-1",
      p_texto: "Tudo certo",
      p_publicar: true,
    });
  });

  it("abre no rascunho guardado e refaz com o diário quando a pessoa pede", async () => {
    linhas = [enviado("r", { texto: "Meu rascunho", publicada_em: null })];
    montar();
    expect((await campo()).value).toBe("Meu rascunho");
    expect(screen.getByRole("button", { name: "Guardar rascunho" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Refazer com o diário de hoje" }));
    expect((await campo()).value).toMatch(/^Semana de/);
    fireEvent.click(screen.getByRole("button", { name: "Guardar rascunho" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Rascunho guardado"));
  });

  it("obra fora do portal guarda, mas não envia", async () => {
    montar(false);
    await campo();
    expect(screen.getByRole("button", { name: "Enviar ao cliente" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Guardar rascunho" })).toBeEnabled();
  });

  it("falha do servidor mantém o texto na tela", async () => {
    fake.rpc.mockResolvedValue({ data: null, error: new Error("x") });
    montar();
    fireEvent.change(await campo(), { target: { value: "Tudo certo" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar ao cliente" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Relatório não enviado", expect.anything()));
    expect((await campo()).value).toBe("Tudo certo");
  });

  it("mostra se o cliente abriu, o texto a um toque, e retira do portal", async () => {
    linhas = [
      enviado("A"),
      enviado("B", { vista_em: "2026-12-15T11:00:00Z" }),
      enviado("C", { retirada_em: "2026-12-15T11:00:00Z" }),
    ];
    montar();
    expect(await screen.findByText("Ainda não aberto")).toBeInTheDocument();
    expect(screen.getByText(/^Aberto em 15\/12\/2026/)).toBeInTheDocument();
    expect(screen.getByText("Retirado")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mais ações de Semana C" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Semana A"));
    expect(screen.getByText(/Laje pronta/)).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole("button", { name: "Mais ações de Semana A" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Retirar do portal" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Retirar" }));
    await waitFor(() => expect(fake.rpc).toHaveBeenCalledWith("projeto_atualizacao_retirar", { p_id: "A" }));
  });

  it("falha ao carregar avisa em vez de mostrar rascunho vazio", async () => {
    fake.responder((c) => (c.tabela === "projeto_atualizacoes" ? { data: null, error: new Error("rede") } : undefined));
    montar();
    expect(await screen.findByText("Não foi possível montar o relatório da semana.")).toBeInTheDocument();
  });
});
