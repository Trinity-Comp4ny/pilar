import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Cliente } from "@/hooks/useClientes";

const h = vi.hoisted(() => ({ mutateAsync: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/pages/clientes/hooks/useContatosCliente", () => ({
  useSalvarContatos: () => ({ mutateAsync: h.mutateAsync, isPending: false }),
}));

import { ContatosCliente } from "./ContatosCliente";

const CLIENTE = {
  id: "c1",
  nome: "Construtora",
  sobrenome: "",
  email: "fin@x.com",
  contato: "11988881111",
  contatos: [{ id: "k1", nome: "Marcelo Andrade", cargo: "Diretor de obras", telefone: "11977776666" }],
} as unknown as Cliente;

function abrir(cliente: Cliente = CLIENTE, podeEditar = true) {
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ContatosCliente cliente={cliente} podeEditar={podeEditar} />
    </QueryClientProvider>
  );
  return user;
}

beforeEach(() => h.mutateAsync.mockClear());

describe("ContatosCliente", () => {
  it("mostra o contato do cadastro e os extras, com iniciais", () => {
    abrir();
    expect(screen.getByText("Marcelo Andrade")).toBeInTheDocument();
    expect(screen.getByText("MA")).toBeInTheDocument();
    expect(screen.getByText("fin@x.com")).toBeInTheDocument();
  });

  it("adiciona um contato pelo +", async () => {
    const user = abrir();
    await user.click(screen.getByRole("button", { name: "Adicionar contato" }));
    const dialog = await screen.findByRole("dialog", { name: "Novo contato" });
    const salvar = screen.getByRole("button", { name: "Salvar" });
    expect(salvar).toBeDisabled();
    await user.type(screen.getByLabelText("Nome"), "Helena Duarte");
    await user.type(screen.getByLabelText("E-mail"), "invalido");
    expect(dialog).toHaveTextContent("E-mail inválido.");
    await user.clear(screen.getByLabelText("E-mail"));
    await user.type(screen.getByLabelText("Cargo"), "Engenheira");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalled());
    const lista = h.mutateAsync.mock.calls[0][0];
    expect(lista).toHaveLength(2);
    expect(lista[1]).toMatchObject({ nome: "Helena Duarte", cargo: "Engenheira" });
  });

  it("edita e remove um contato pelo menu", async () => {
    const user = abrir();
    await user.click(screen.getByRole("button", { name: /Marcelo Andrade/ }));
    await user.click(await screen.findByRole("menuitem", { name: "Remover" }));
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledWith([]));
  });

  it("sem permissão não oferece o +; sem contato mostra o vazio", () => {
    abrir({ ...CLIENTE, email: "", contato: "", contatos: [] } as unknown as Cliente, false);
    expect(screen.queryByRole("button", { name: "Adicionar contato" })).not.toBeInTheDocument();
    expect(screen.getByText("Nenhum contato ainda.")).toBeInTheDocument();
  });
});
