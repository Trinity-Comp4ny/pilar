import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";

type Opcoes = { onSuccess?: () => void; onError?: () => void };
const excluir = vi.fn();
const restaurar = vi.fn();
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/hooks/usePropostas", () => ({
  useDeleteProposta: () => ({ mutate: excluir }),
  useRestoreProposta: () => ({ mutate: restaurar }),
}));

import { useExcluirProposta } from "./useExcluirProposta";

describe("useExcluirProposta", () => {
  beforeEach(() => vi.clearAllMocks());

  it("exclui, avisa com desfazer e segue o fluxo da tela", () => {
    excluir.mockImplementation((_id: string, o: Opcoes) => o.onSuccess?.());
    const depois = vi.fn();
    const { result } = renderHook(() => useExcluirProposta());
    result.current("p1", "Casa Alfa", depois);

    expect(depois).toHaveBeenCalled();
    const [titulo, opcoes] = toast.success.mock.calls[0] as [string, { action: { onClick: () => void } }];
    expect(titulo).toBe("Proposta removida");

    restaurar.mockImplementation((_id: string, o: Opcoes) => o.onSuccess?.());
    opcoes.action.onClick();
    expect(restaurar).toHaveBeenCalledWith("p1", expect.anything());
    expect(toast.success).toHaveBeenLastCalledWith("Proposta restaurada");
  });

  it("falha ao restaurar avisa", () => {
    excluir.mockImplementation((_id: string, o: Opcoes) => o.onSuccess?.());
    restaurar.mockImplementation((_id: string, o: Opcoes) => o.onError?.());
    const { result } = renderHook(() => useExcluirProposta());
    result.current("p1", "Casa Alfa", vi.fn());
    (toast.success.mock.calls[0][1] as { action: { onClick: () => void } }).action.onClick();
    expect(toast.error).toHaveBeenCalledWith("Erro ao restaurar");
  });

  it("falha ao excluir avisa e não segue", () => {
    excluir.mockImplementation((_id: string, o: Opcoes) => o.onError?.());
    const depois = vi.fn();
    const { result } = renderHook(() => useExcluirProposta());
    result.current("p1", "Casa Alfa", depois);
    expect(toast.error).toHaveBeenCalledWith("Erro ao remover");
    expect(depois).not.toHaveBeenCalled();
  });
});
