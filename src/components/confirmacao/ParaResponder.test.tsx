import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

// "Para responder" (SPEC 177): um toque registra a situação; bloqueio exige o motivo.

const h = vi.hoisted(() => ({ pedidos: [] as unknown[], confirmar: vi.fn(async (_: unknown) => {}) }));
vi.mock("@/hooks/useConfirmacoes", () => ({
  usePedidosParaMim: () => ({ data: h.pedidos }),
  useConfirmarDisciplina: () => ({ mutateAsync: h.confirmar, isPending: false }),
}));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

import { ParaResponder } from "./ParaResponder";

const pedido = {
  id: "c1",
  disciplina_id: "d1",
  projeto_id: "p1",
  motivo: "arquivo_novo",
  evidencia: { fonte: "google_drive", novos: 2, pasta: "Elétrica" },
  pedido_em: new Date().toISOString(),
  disciplina: "Elétrica",
  projeto: "Residência Silva",
};
const montar = () =>
  render(
    <MemoryRouter>
      <ParaResponder />
    </MemoryRouter>
  );

describe("ParaResponder", () => {
  beforeEach(() => {
    h.pedidos = [pedido];
    h.confirmar.mockClear();
  });

  it("sem pedido não ocupa espaço", () => {
    h.pedidos = [];
    expect(montar().container).toBeEmptyDOMElement();
  });

  it("diz por que está perguntando, com a fonte", () => {
    montar();
    expect(screen.getByText(/2 arquivos novos em Google Drive, pasta Elétrica\./)).toBeInTheDocument();
  });

  it("um toque registra a situação", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Em revisão" }));
    expect(h.confirmar).toHaveBeenCalledWith({ disciplinaId: "d1", resposta: "em_revisao" });
  });

  it("bloqueada só registra com o motivo escrito", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Outra resposta" }));
    await userEvent.click(screen.getByRole("radio", { name: "Bloqueada" }));
    expect(screen.getByRole("button", { name: "Registrar" })).toBeDisabled();
    await userEvent.type(screen.getByLabelText("O que está bloqueando?"), "Falta a planta");
    await userEvent.click(screen.getByRole("button", { name: "Registrar" }));
    expect(h.confirmar).toHaveBeenCalledWith(
      expect.objectContaining({ disciplinaId: "d1", resposta: "bloqueada", observacao: "Falta a planta" })
    );
  });
});
