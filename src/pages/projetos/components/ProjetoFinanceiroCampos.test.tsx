import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { novoMarco } from "../lib/marcosCobranca";
import { ProjetoFinanceiroCampos } from "./ProjetoFinanceiroCampos";

function formFalso(extra: Record<string, unknown> = {}) {
  return {
    isEditMode: false,
    tipoCobranca: "parcelas",
    setTipoCobranca: vi.fn(),
    marcos: [novoMarco("", "100")],
    setMarcos: vi.fn(),
    handleInputChange: vi.fn(),
    formData: { valor_contrato: "R$ 1.000,00", parcelas: "1", dia_pagamento: "" },
    ...extra,
  } as never;
}

describe("ProjetoFinanceiroCampos", () => {
  it("por parcelas mostra parcelas e dia fixo e deixa trocar para etapas", () => {
    const form = formFalso();
    render(<ProjetoFinanceiroCampos form={form} porEtapa={false} />);
    fireEvent.change(screen.getByLabelText("Parcelas"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText(/Dia fixo/), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: "Por etapa (percentual)" }));
    fireEvent.click(screen.getByRole("button", { name: "Por parcelas" }));
    const f = form as unknown as {
      handleInputChange: ReturnType<typeof vi.fn>;
      setTipoCobranca: ReturnType<typeof vi.fn>;
    };
    expect(f.handleInputChange).toHaveBeenCalledWith("parcelas", "3");
    expect(f.handleInputChange).toHaveBeenCalledWith("dia_pagamento", "25");
    expect(f.setTipoCobranca).toHaveBeenCalledWith("etapas");
    expect(f.setTipoCobranca).toHaveBeenCalledWith("parcelas");
  });

  it("por etapa troca parcelas pelo editor de etapas", () => {
    render(<ProjetoFinanceiroCampos form={formFalso({ tipoCobranca: "etapas" })} porEtapa />);
    expect(screen.queryByLabelText("Parcelas")).toBeNull();
    expect(screen.getByRole("button", { name: "Adicionar etapa" })).toBeInTheDocument();
  });

  it("em edição não oferece escolher como cobrar", () => {
    render(<ProjetoFinanceiroCampos form={formFalso({ isEditMode: true })} porEtapa={false} />);
    expect(screen.queryByRole("button", { name: "Por parcelas" })).toBeNull();
    expect(screen.queryByLabelText(/Dia fixo/)).toBeNull();
  });
});
