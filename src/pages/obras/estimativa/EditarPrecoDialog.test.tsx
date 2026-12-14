import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EditarPrecoDialog } from "./EditarPrecoDialog";

const base = { rotulo: "Item", fase: "adic", servicos: [] as string[] };
const composicao = {
  ...base,
  tipo: "por_composicao",
  base: "projecao_m2",
  insumos: [{ codigo: 1, rotulo: "Insumo", unidade: "un", qtd: 1 }],
  acrescimo_pct: 50,
  referencia_por_base: 300,
} as never;
const registro = () => ({ atualizadoEm: "2026-12-01T10:00:00.000Z", atualizadoPor: "u-1" });

function abrir(adicional: never, atual?: Record<string, unknown>) {
  const onSalvar = vi.fn();
  render(
    <EditarPrecoDialog
      item={{ rotulo: "Fundação", adicional }}
      atual={atual}
      onFechar={vi.fn()}
      onSalvar={onSalvar}
      registro={registro}
    />
  );
  return onSalvar;
}

describe("EditarPrecoDialog com campos de percentual e de reais", () => {
  it("mostra a referência da Pilar e grava os dois campos", async () => {
    const user = userEvent.setup();
    const onSalvar = abrir(composicao);
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByText(/Referência da Pilar: 50%/)).toBeInTheDocument();
    await user.type(within(dialogo).getByLabelText(/Mão de obra e perdas/), "40");
    await user.type(within(dialogo).getByLabelText(/sem preço no SINAPI/), "35000");
    await user.type(within(dialogo).getByLabelText(/Observação/), " tabela do fornecedor ");
    await user.click(within(dialogo).getByRole("button", { name: "Salvar valor" }));
    expect(onSalvar).toHaveBeenCalledWith(
      expect.objectContaining({ acrescimo_pct: 40, referencia_por_base: 350, observacao: "tabela do fornecedor" })
    );
  });

  it("começa com o valor que a empresa já definiu", async () => {
    abrir(composicao, { acrescimo_pct: 25.5, referencia_por_base: 400 });
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByLabelText(/Mão de obra e perdas/)).toHaveValue("25,5");
  });

  it("número inválido no percentual mostra o campo e não grava", async () => {
    const user = userEvent.setup();
    const onSalvar = abrir(composicao);
    const dialogo = await screen.findByRole("dialog");
    await user.type(within(dialogo).getByLabelText(/Mão de obra e perdas/), "abc");
    await user.click(within(dialogo).getByRole("button", { name: "Salvar valor" }));
    expect(within(dialogo).getByRole("alert")).toHaveTextContent(/Confira "Mão de obra e perdas/);
    expect(onSalvar).not.toHaveBeenCalled();
  });

  it("percentual acima do limite é recusado", async () => {
    const user = userEvent.setup();
    const onSalvar = abrir(composicao);
    const dialogo = await screen.findByRole("dialog");
    await user.type(within(dialogo).getByLabelText(/Mão de obra e perdas/), "400");
    await user.click(within(dialogo).getByRole("button", { name: "Salvar valor" }));
    expect(within(dialogo).getByRole("alert")).toHaveTextContent(/Confira os valores/);
    expect(onSalvar).not.toHaveBeenCalled();
  });

  it("item sem referência diz a unidade do preço", async () => {
    abrir({ ...base, tipo: "a_definir", unidade: "m²" } as never);
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByText("Por m².")).toBeInTheDocument();
  });
});
