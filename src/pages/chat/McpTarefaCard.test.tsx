import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { McpTarefaCard } from "./McpTarefaCard";

const revisar = vi.hoisted(() => vi.fn());
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("./hooks/useMcpTarefas", () => ({
  useMcpTarefasRevisar: () => ({ mutateAsync: revisar, isPending: false }),
}));
vi.mock("sonner", () => ({ toast: toastMock }));

const pedido = {
  id: "r1",
  tarefa_id: "t1",
  projeto_id: "p1",
  titulo: "Revisar planta",
  projeto_nome: "Seed",
  status_anterior: "a_fazer" as const,
  status_destino: "concluida" as const,
};

beforeEach(() => vi.clearAllMocks());

describe("McpTarefaCard", () => {
  it.each([
    ["Revisar e aprovar", "Aprovar mudança", true, "Status da tarefa atualizado"],
    ["Rejeitar", "Rejeitar", false, "Solicitação rejeitada"],
  ])("confirms before acting (%s)", async (abrir, confirmar, aprovar, aviso) => {
    revisar.mockResolvedValue({});
    render(<McpTarefaCard pedido={pedido} />);
    await userEvent.click(screen.getByRole("button", { name: abrir }));
    expect(revisar).not.toHaveBeenCalled();
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: confirmar }));
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith(aviso));
    expect(revisar).toHaveBeenCalledWith({ id: "r1", aprovar });
  });

  it("keeps the dialog open when the review fails", async () => {
    revisar.mockRejectedValue(new Error("stale"));
    render(<McpTarefaCard pedido={pedido} />);
    await userEvent.click(screen.getByRole("button", { name: "Revisar e aprovar" }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Aprovar mudança" }));
    await waitFor(() => expect(toastMock.error).toHaveBeenCalled());
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });
});
