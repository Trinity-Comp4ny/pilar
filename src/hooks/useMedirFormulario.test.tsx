import { fireEvent, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { analytics } from "@/lib/analytics";
import { useMedirFormulario } from "./useMedirFormulario";

vi.mock("@/lib/analytics", () => ({ analytics: { track: vi.fn() } }));

function Formulario({ open }: { open: boolean }) {
  const medir = useMedirFormulario(open, "Novo cliente");
  return (
    <form onChange={medir.aoMexer}>
      <input aria-label="nome" />
      <button type="button" onClick={medir.aoEnviar}>
        Salvar
      </button>
      <button type="button" onClick={medir.aoFechar}>
        Cancelar
      </button>
    </form>
  );
}

describe("useMedirFormulario", () => {
  beforeEach(() => vi.clearAllMocks());

  it("fechar sem mexer em nada não é abandono", () => {
    const { getByText } = render(<Formulario open />);
    fireEvent.click(getByText("Cancelar"));
    expect(analytics.track).toHaveBeenCalledTimes(1);
    expect(analytics.track).toHaveBeenCalledWith("formulario_aberto", { rotulo: "Novo cliente" });
  });

  it("abandono conta o campo uma vez, diz se tentou salvar e nunca leva o que foi digitado", () => {
    const { getByText, getByLabelText } = render(<Formulario open />);
    fireEvent.change(getByLabelText("nome"), { target: { value: "Construtora" } });
    fireEvent.change(getByLabelText("nome"), { target: { value: "Construtora Silva" } });
    fireEvent.click(getByText("Salvar"));
    fireEvent.click(getByText("Cancelar"));
    expect(analytics.track).toHaveBeenLastCalledWith("formulario_abandonado", {
      rotulo: "Novo cliente",
      campos_mexidos: 1,
      tentou_salvar: true,
    });
    expect(JSON.stringify(vi.mocked(analytics.track).mock.calls)).not.toContain("Silva");
  });

  it("reabrir começa do zero", () => {
    const { getByText, getByLabelText, rerender } = render(<Formulario open />);
    fireEvent.change(getByLabelText("nome"), { target: { value: "x" } });
    rerender(<Formulario open={false} />);
    rerender(<Formulario open />);
    vi.mocked(analytics.track).mockClear();
    fireEvent.click(getByText("Cancelar"));
    expect(analytics.track).not.toHaveBeenCalled();
  });
});
