import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { McpOperacaoCard } from "./McpOperacaoCard";

const revisar = vi.hoisted(() => vi.fn());
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("./hooks/useMcpOperacoes", () => ({
  useMcpOperacoesRevisar: () => ({ mutateAsync: revisar, isPending: false }),
}));
vi.mock("sonner", () => ({ toast: toastMock }));

const pedido = {
  id: "r1",
  operacao: "convidar_portal" as const,
  registro_id: "c1",
  titulo: "Lima",
  email: "dono@lima.test",
};

beforeEach(() => vi.clearAllMocks());

describe("McpOperacaoCard", () => {
  it("shows who gets the invite and sends only after the second confirmation", async () => {
    revisar.mockResolvedValue(undefined);
    render(<McpOperacaoCard pedido={pedido} />);
    expect(screen.getByText("dono@lima.test")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Enviar convite" }));
    expect(revisar).not.toHaveBeenCalled();
    const [, confirmar] = screen.getAllByRole("button", { name: "Enviar convite", hidden: true });
    await userEvent.click(confirmar);
    expect(revisar).toHaveBeenCalledWith({ pedido, aprovar: true });
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith("Convite enviado"));
  });
});
