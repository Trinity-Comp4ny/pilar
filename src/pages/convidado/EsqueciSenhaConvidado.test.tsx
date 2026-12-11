import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import EsqueciSenhaConvidado from "./EsqueciSenhaConvidado";

const h = vi.hoisted(() => ({ invoke: vi.fn(), toastError: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: h.invoke } } }));
vi.mock("sonner", () => ({ toast: { error: h.toastError } }));
vi.mock("@/hooks/usePageTitle", () => ({ usePageTitle: vi.fn() }));

const montar = (produto: "campo" | "portal") =>
  render(
    <MemoryRouter>
      <EsqueciSenhaConvidado produto={produto} />
    </MemoryRouter>
  );

async function pedir(email: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("E-mail"), email);
  await user.click(screen.getByRole("button", { name: /Enviar link/ }));
}

beforeEach(() => {
  vi.clearAllMocks();
  h.invoke.mockResolvedValue({ data: { ok: true }, error: null });
});

describe("EsqueciSenhaConvidado", () => {
  it.each([
    ["campo", "/campo/login"],
    ["portal", "/cliente/login"],
  ] as const)("no %s envia o pedido e volta para o login certo", async (produto, login) => {
    montar(produto);
    expect(screen.getByRole("link", { name: "Voltar para o login" })).toHaveAttribute("href", login);
    await pedir("Ana@Obra.com");
    expect(await screen.findByText("Confira seu e-mail")).toBeInTheDocument();
    expect(h.invoke).toHaveBeenCalledWith("convidado-esqueci-senha", { body: { produto, email: "ana@obra.com" } });
  });

  it("e-mail inválido não chama o servidor", async () => {
    montar("portal");
    await pedir("ana@");
    expect(h.toastError).toHaveBeenCalledWith("Informe um e-mail válido");
    expect(h.invoke).not.toHaveBeenCalled();
  });

  it("falha do servidor avisa e mantém o formulário", async () => {
    h.invoke.mockResolvedValue({ data: null, error: new Error("429") });
    montar("campo");
    await pedir("joao@obra.com");
    await waitFor(() => expect(h.toastError).toHaveBeenCalledWith("Não foi possível enviar agora", expect.anything()));
    expect(screen.getByLabelText("E-mail")).toHaveValue("joao@obra.com");
  });
});
