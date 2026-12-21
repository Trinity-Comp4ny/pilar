import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { novoMarco } from "../lib/marcosCobranca";
import { MarcosCobrancaEditor } from "./MarcosCobrancaEditor";

describe("MarcosCobrancaEditor", () => {
  it("mostra o valor calculado e avisa quando a soma não fecha 100%", () => {
    const marcos = [novoMarco("Entrada", "30"), novoMarco("Entrega", "60")];
    render(<MarcosCobrancaEditor marcos={marcos} onChange={vi.fn()} contrato={1000} />);
    expect(screen.getByRole("status")).toHaveTextContent("Soma: 90%");
    expect(screen.getByText(/precisa fechar 100%/)).toBeInTheDocument();
    expect(screen.getByText(/300,00/)).toBeInTheDocument();
  });

  it("soma 100% sem aviso e pede o valor do contrato quando falta", () => {
    const marcos = [novoMarco("Entrada", "40"), novoMarco("Entrega", "60")];
    render(<MarcosCobrancaEditor marcos={marcos} onChange={vi.fn()} contrato={0} />);
    expect(screen.getByRole("status")).toHaveTextContent("Soma: 100%");
    expect(screen.queryByText(/precisa fechar 100%/)).toBeNull();
    expect(screen.getAllByText("Defina o valor")).toHaveLength(2);
  });

  it("edita percentual, adiciona e remove etapa", () => {
    const onChange = vi.fn();
    const marcos = [novoMarco("Entrada", "40"), novoMarco("Entrega", "60")];
    render(<MarcosCobrancaEditor marcos={marcos} onChange={onChange} contrato={1000} />);
    fireEvent.change(screen.getByLabelText("Etapa 1"), { target: { value: "Sinal" } });
    expect(onChange.mock.calls[0][0][0].nome).toBe("Sinal");
    fireEvent.click(screen.getByRole("button", { name: "Adicionar etapa" }));
    expect(onChange.mock.calls[1][0]).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Remover etapa 2" }));
    expect(onChange.mock.calls[2][0]).toHaveLength(1);
  });

  it("com uma etapa só não oferece remover", () => {
    render(<MarcosCobrancaEditor marcos={[novoMarco("Única", "100")]} onChange={vi.fn()} contrato={500} />);
    expect(screen.queryByRole("button", { name: /Remover etapa/ })).toBeNull();
  });

  it("edita percentual e dias para pagar", () => {
    const onChange = vi.fn();
    render(<MarcosCobrancaEditor marcos={[novoMarco("Entrada", "100")]} onChange={onChange} contrato={1000} />);
    fireEvent.change(screen.getByDisplayValue("100"), { target: { value: "50" } });
    expect(onChange.mock.calls[0][0][0].percentual).toBe("50");
    fireEvent.change(screen.getByDisplayValue("5"), { target: { value: "10" } });
    expect(onChange.mock.calls[1][0][0].dias_para_pagar).toBe("10");
  });
});
