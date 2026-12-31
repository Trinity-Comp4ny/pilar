import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { concluirComDesfazer, criarConcluir } from "./concluirTarefa";
import type { ItemTrabalho } from "./useItensTrabalho";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const item = { id: "t1", tipo: "tarefa", etapaId: "e-rev", status: "em_andamento" } as unknown as ItemTrabalho;
const desfazer = () =>
  (vi.mocked(toast.success).mock.calls[0][1] as unknown as { action: { onClick: () => void } }).action.onClick();

beforeEach(() => vi.clearAllMocks());

describe("concluirComDesfazer", () => {
  it("conclui e o Desfazer devolve etapa e status", async () => {
    const gravar = vi.fn().mockResolvedValue(undefined);
    await concluirComDesfazer(item, "e-ok", gravar, vi.fn());
    expect(gravar).toHaveBeenLastCalledWith({ etapa_id: "e-ok", status: "concluida" });
    desfazer();
    expect(gravar).toHaveBeenLastCalledWith({ etapa_id: "e-rev", status: "em_andamento" });
  });

  it("falha ao concluir ou ao desfazer avisa e recarrega", async () => {
    const recarregar = vi.fn();
    await concluirComDesfazer(item, "e-ok", vi.fn().mockRejectedValue(new Error("x")), recarregar);
    expect(toast.error).toHaveBeenLastCalledWith("Não deu para concluir.");
    const gravar = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValue(new Error("x"));
    await concluirComDesfazer(item, "e-ok", gravar, recarregar);
    desfazer();
    await vi.waitFor(() => expect(toast.error).toHaveBeenLastCalledWith("Não deu para desfazer."));
    expect(recarregar).toHaveBeenCalledTimes(2);
  });
});

describe("criarConcluir", () => {
  const montar = (bloqueado = false) => {
    const deps = {
      etapas: [{ id: "e-ok", bucket: "concluida" }],
      bloqueado: () => bloqueado,
      patchTarefa: vi.fn(),
      atualizar: vi.fn().mockResolvedValue(undefined),
      recarregar: vi.fn(),
    };
    return { deps, concluir: criarConcluir(deps) };
  };

  it("grava na coluna de concluídas", () => {
    const { deps, concluir } = montar();
    concluir(item);
    expect(deps.atualizar).toHaveBeenCalledWith({ id: "t1", input: { etapa_id: "e-ok", status: "concluida" } });
  });

  it("sem permissão não grava", () => {
    const { deps, concluir } = montar(true);
    concluir(item);
    expect(deps.atualizar).not.toHaveBeenCalled();
  });
});
