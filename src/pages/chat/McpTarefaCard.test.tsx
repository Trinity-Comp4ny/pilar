import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { McpTarefaCard } from "./McpTarefaCard";

const revisar = vi.hoisted(() => vi.fn());
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("./hooks/useMcpTarefas", () => ({
  useMcpTarefasRevisar: () => ({ mutateAsync: revisar, isPending: false }),
}));
vi.mock("sonner", () => ({ toast: toastMock }));

const item = (id: string, titulo: string) => ({
  tarefa_id: id,
  projeto_id: "p1",
  projeto_nome: "Seed",
  titulo,
  status_anterior: "fazendo" as const,
});
const pedido = {
  id: "r1",
  status_destino: "concluida" as const,
  itens: [item("t1", "Revisar planta"), item("t2", "Enviar memorial")],
};

beforeEach(() => vi.clearAllMocks());

describe("McpTarefaCard", () => {
  it("shows the tasks inside the card and applies only the checked ones", async () => {
    revisar.mockResolvedValue({});
    render(<McpTarefaCard pedido={pedido} />);
    expect(screen.queryByText("Revisar planta")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ver as 2" }));
    await userEvent.click(screen.getByRole("checkbox", { name: /Enviar memorial/ }));
    await userEvent.click(screen.getByRole("button", { name: "Aprovar 1" }));
    expect(revisar).toHaveBeenCalledWith({ id: "r1", aprovar: true, excluir: ["t2"] });
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith("Feito"));
  });

  it("cannot approve with nothing checked", async () => {
    render(<McpTarefaCard pedido={pedido} />);
    await userEvent.click(screen.getByRole("button", { name: "Ver as 2" }));
    for (const caixa of screen.getAllByRole("checkbox")) await userEvent.click(caixa);
    expect(screen.getByRole("button", { name: "Aprovar 0" })).toBeDisabled();
  });

  it("rejects the whole request and reports a failure", async () => {
    revisar.mockRejectedValue(new Error("stale"));
    render(<McpTarefaCard pedido={pedido} />);
    await userEvent.click(screen.getByRole("button", { name: "Rejeitar" }));
    expect(revisar).toHaveBeenCalledWith({ id: "r1", aprovar: false, excluir: [] });
    await waitFor(() => expect(toastMock.error).toHaveBeenCalled());
  });
});
