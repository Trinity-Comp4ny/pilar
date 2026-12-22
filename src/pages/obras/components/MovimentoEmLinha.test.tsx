import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { formatDateLocal } from "@/lib/businessDays";
import type { MaterialComMovimentos } from "@/pages/obras/hooks/useObraEstoque";

const h = vi.hoisted(() => ({ salvar: vi.fn(), toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/pages/obras/hooks/useObraEstoque", () => ({
  useSaveMovimento: () => ({ mutateAsync: h.salvar, isPending: false }),
}));
vi.mock("@/components/ui/date-picker", () => ({
  DatePicker: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <input aria-label="Data" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

import { MovimentoEmLinha } from "./MovimentoEmLinha";

const material = { id: "mat-1", nome: "Cimento", unidade: "sc", movimentos: [] } as unknown as MaterialComMovimentos;
const digitar = (rotulo: string, valor: string) =>
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
const registrar = () => fireEvent.click(screen.getByRole("button", { name: "Registrar" }));
function montar() {
  const onFechar = vi.fn();
  render(<MovimentoEmLinha obraId="obra-1" material={material} onFechar={onFechar} />);
  return onFechar;
}

describe("MovimentoEmLinha", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.salvar.mockResolvedValue(undefined);
  });

  it.each(["", "0", "-2", "abc"])("quantidade %j é recusada e o aviso some ao digitar", (q) => {
    montar();
    digitar("Quantidade em sc", q);
    registrar();
    expect(screen.getByRole("alert")).toHaveTextContent("maior que zero");
    expect(h.salvar).not.toHaveBeenCalled();
    digitar("Quantidade em sc", "1");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("entrada grava quantidade com vírgula, data e valor unitário, e fecha", async () => {
    const onFechar = montar();
    digitar("Quantidade em sc", "12,5");
    digitar("Data", "2026-12-01");
    digitar("Valor unitário (opcional)", "3890");
    registrar();
    await waitFor(() => expect(onFechar).toHaveBeenCalled());
    expect(h.salvar).toHaveBeenCalledWith(
      expect.objectContaining({
        obra_material_id: "mat-1",
        tipo: "entrada",
        quantidade: 12.5,
        data: "2026-12-01",
        valor_unitario: 38.9,
      })
    );
    expect(h.toast.success).toHaveBeenCalledWith("Entrada registrada");
  });

  it("entrada sem valor grava nulo, e data apagada volta para hoje", async () => {
    montar();
    digitar("Quantidade em sc", "1");
    digitar("Data", "");
    registrar();
    await waitFor(() => expect(h.salvar).toHaveBeenCalled());
    expect(h.salvar.mock.calls[0][0]).toMatchObject({ valor_unitario: null, data: formatDateLocal(new Date()) });
  });

  it("baixa não envia valor, mesmo digitado antes", async () => {
    montar();
    digitar("Valor unitário (opcional)", "5000");
    fireEvent.click(screen.getByRole("radio", { name: /Baixa/ }));
    expect(screen.queryByLabelText("Valor unitário (opcional)")).not.toBeInTheDocument();
    digitar("Quantidade em sc", "3");
    registrar();
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith("Baixa registrada"));
    expect(h.salvar.mock.calls[0][0]).toMatchObject({ tipo: "baixa", valor_unitario: null });
  });

  it("falha avisa e mantém aberto; cancelar fecha", async () => {
    h.salvar.mockRejectedValueOnce(new Error("sem rede")).mockRejectedValueOnce("x");
    const onFechar = montar();
    digitar("Quantidade em sc", "3");
    registrar();
    await waitFor(() =>
      expect(h.toast.error).toHaveBeenCalledWith("Não foi possível salvar", { description: "sem rede" })
    );
    registrar();
    await waitFor(() =>
      expect(h.toast.error).toHaveBeenCalledWith("Não foi possível salvar", { description: "Tente novamente" })
    );
    expect(onFechar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onFechar).toHaveBeenCalled();
  });
});
