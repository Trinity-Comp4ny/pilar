import { beforeEach, describe, expect, it, vi } from "vitest";
import { avisarExclusao } from "./avisarExclusao";

const h = vi.hoisted(() => ({ restaurar: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/softDelete", () => ({ restaurar: h.restaurar }));
vi.mock("sonner", () => ({ toast: { success: h.success, error: h.error } }));

const desfazer = () => h.success.mock.calls[0][1].action.onClick() as Promise<void>;

describe("avisarExclusao", () => {
  beforeEach(() => vi.clearAllMocks());

  it("Desfazer restaura o registro e manda reler a lista", async () => {
    h.restaurar.mockResolvedValue(null);
    const reler = vi.fn();
    avisarExclusao("Obra excluída", "obras", "o1", reler);
    expect(h.success).toHaveBeenCalledWith("Obra excluída", expect.objectContaining({ duration: 8000 }));
    await desfazer();
    expect(h.restaurar).toHaveBeenCalledWith("obras", "o1");
    expect(reler).toHaveBeenCalled();
    expect(h.success).toHaveBeenLastCalledWith("Exclusão desfeita");
  });

  it("restauração negada avisa e não relê", async () => {
    h.restaurar.mockResolvedValue({ message: "negado" });
    const reler = vi.fn();
    avisarExclusao("Obra excluída", "obras", "o1", reler);
    await desfazer();
    expect(h.error).toHaveBeenCalledWith("Não foi possível desfazer", expect.anything());
    expect(reler).not.toHaveBeenCalled();
  });
});
