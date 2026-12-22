import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fake, rpcComEmpresa } from "@/pages/obras/testing/supabaseFake";
import type { ObraRegistro } from "@/pages/obras/hooks/useObraRegistros";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/pages/obras/testing/supabaseFake")).fake.supabase,
}));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
);

import { AntesDeFechar } from "./AntesDeFechar";
import { SemanaNoCanteiro } from "./SemanaNoCanteiro";

const pedido = (over: Record<string, unknown> = {}) => ({
  id: "af1",
  o_que: "Parede da pia",
  onde: "Cozinha",
  mostrar: null,
  fecha_em: null,
  fotos_minimas: 3,
  fechado_em: null,
  obra_registro: [{ fotos: ["a"] }],
  ...over,
});

let erroDeEscrita = false;
function montar(pedidos: unknown[], canEdit = true) {
  fake.responder((c) => {
    if (c.tabela !== "obra_antes_fechar") return undefined;
    if (c.op === "select") return { data: pedidos, error: null };
    return { data: null, error: erroDeEscrita ? { message: "rls" } : null };
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <AntesDeFechar obraId="o1" canEdit={canEdit} />
    </QueryClientProvider>
  );
  return userEvent.setup();
}
const escrita = (op: string) => fake.chamadas.find((c) => c.tabela === "obra_antes_fechar" && c.op === op);

beforeEach(() => {
  vi.clearAllMocks();
  fake.reset();
  rpcComEmpresa();
  erroDeEscrita = false;
});

describe("AntesDeFechar", () => {
  it("conta as fotos dos registros e só libera quando chega ao mínimo", async () => {
    const user = montar([pedido(), pedido({ id: "af2", o_que: "Forro", obra_registro: [{ fotos: ["a", "b", "c"] }] })]);
    expect(await screen.findByText("1 de 3 fotos")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Pode fechar" })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Pode fechar" }));
    await waitFor(() => expect(escrita("update")?.payload).toEqual({ fechado_em: expect.any(String) }));
    expect(escrita("update")?.filtros).toContainEqual(["eq", "id", "af2"]);
  });

  it("pede uma foto nova", async () => {
    const user = montar([]);
    await user.click(await screen.findByRole("button", { name: "Pedir foto" }));
    const d = await screen.findByRole("dialog");
    expect(within(d).getByRole("button", { name: "Pedir" })).toBeDisabled();
    await user.type(within(d).getByLabelText("O que vai fechar *"), " Forro ");
    await user.type(within(d).getByLabelText("Onde"), "Banho");
    await user.type(within(d).getByLabelText("O que precisa aparecer"), "caixas");
    await user.clear(within(d).getByLabelText("Fotos, no mínimo"));
    expect(within(d).getByRole("button", { name: "Pedir" })).toBeDisabled();
    await user.type(within(d).getByLabelText("Fotos, no mínimo"), "2");
    await user.click(within(d).getByRole("button", { name: "Pedir" }));
    await waitFor(() =>
      expect(escrita("insert")?.payload).toMatchObject({
        o_que: "Forro",
        onde: "Banho",
        mostrar: "caixas",
        fecha_em: null,
        fotos_minimas: 2,
        obra_id: "o1",
      })
    );
    expect(toast.success).toHaveBeenCalledWith("Pedido feito", expect.anything());
  });

  it("edita, fecha sem as fotos e exclui pelo menu", async () => {
    const user = montar([pedido()]);
    const menu = async (item: string) => {
      await user.click(await screen.findByRole("button", { name: "Mais ações de Parede da pia" }));
      await user.click(await screen.findByRole("menuitem", { name: item }));
    };
    await menu("Editar");
    const d = await screen.findByRole("dialog");
    expect(within(d).getByLabelText("Onde")).toHaveValue("Cozinha");
    await user.click(within(d).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(escrita("update")?.payload).toMatchObject({ o_que: "Parede da pia", fotos_minimas: 3 }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await menu("Fechar sem as fotos");
    await waitFor(() =>
      expect(fake.chamadas.filter((c) => c.op === "update").at(-1)?.payload).toEqual({ fechado_em: expect.any(String) })
    );

    await menu("Excluir");
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(escrita("delete")?.filtros).toContainEqual(["eq", "id", "af1"]));
  });

  it("falha ao gravar avisa e mantém o formulário aberto", async () => {
    erroDeEscrita = true;
    const user = montar([pedido({ obra_registro: [{ fotos: ["a", "b", "c"] }] })]);
    await user.click(await screen.findByRole("button", { name: "Pode fechar" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Não deu para mudar o pedido", expect.anything()));
    await user.click(screen.getByRole("button", { name: "Pedir foto" }));
    await user.type(await screen.findByLabelText("O que vai fechar *"), "x");
    await user.click(screen.getByRole("button", { name: "Pedir" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Não deu para salvar o pedido", expect.anything()));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("os fechados ficam recolhidos e podem ser reabertos", async () => {
    const user = montar([pedido({ fechado_em: "2026-12-20T10:00:00Z", obra_registro: [] })]);
    expect(await screen.findByText("Nada esperando foto agora.")).toBeInTheDocument();
    await user.click(screen.getByText("1 já fechado"));
    expect(screen.getByText("sem foto")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mais ações de Parede da pia" }));
    await user.click(await screen.findByRole("menuitem", { name: "Reabrir" }));
    await waitFor(() => expect(escrita("update")?.payload).toEqual({ fechado_em: null }));
  });

  it("quem só vê não pede nem muda; sem pedido, o bloco some", async () => {
    montar([pedido()], false);
    expect(await screen.findByText("Parede da pia")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("SemanaNoCanteiro", () => {
  const reg = (data_registro: string, autor_nome: string, fotos: string[]) =>
    ({ data_registro, autor_nome, fotos }) as ObraRegistro;
  const hoje = new Date("2026-12-22T12:00:00");

  it("conta só os últimos 7 dias", () => {
    render(
      <SemanaNoCanteiro
        hoje={hoje}
        registros={[
          reg("2026-12-22", "Zé", ["a", "b"]),
          reg("2026-12-22", "Ana", []),
          reg("2026-12-16", "Zé", ["c"]),
          reg("2026-12-15", "Antigo", ["d"]),
        ]}
      />
    );
    const linha = (r: string) => screen.getByText(r).nextElementSibling?.textContent;
    expect(linha("Registros")).toBe("3");
    expect(linha("Dias com registro")).toBe("2 de 7");
    expect(linha("Pessoas que registraram")).toBe("2");
    expect(linha("Fotos")).toBe("3");
  });

  it("semana sem registro não mostra zeros", () => {
    const { container } = render(<SemanaNoCanteiro hoje={hoje} registros={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
