import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { TEMA_PADRAO, guardarTema } from "@/lib/tema";
import Aparencia from "./Aparencia";

vi.mock("@/components/PilarPage", () => ({
  PilarPage: ({ children, actions }: { children: ReactNode; actions: ReactNode }) => (
    <div>
      {actions}
      {children}
    </div>
  ),
}));

const raiz = document.documentElement.style;
afterEach(() => guardarTema(TEMA_PADRAO));

describe("Aparência", () => {
  it("muda o canto do botão no app inteiro e volta ao padrão", () => {
    render(<Aparencia />);
    expect(screen.getByRole("button", { name: "Copiar ajustes" })).toBeDisabled();
    const cantos = screen.getByRole("radiogroup", { name: "Canto do botão" });
    fireEvent.click(within(cantos).getByRole("radio", { name: "Pílula" }));
    expect(raiz.getPropertyValue("--tema-canto-botao")).toBe("999px");
    expect(screen.getByLabelText("Ajustes para copiar")).toHaveTextContent("--tema-canto-botao: 999px;");
    fireEvent.click(screen.getByRole("button", { name: "Voltar ao padrão" }));
    expect(raiz.getPropertyValue("--tema-canto-botao")).toBe("");
  });

  it("cor pela metade não aplica; cor escura avisa", () => {
    render(<Aparencia />);
    const campo = screen.getByLabelText("Código do verde");
    fireEvent.change(campo, { target: { value: "#1F5" } });
    expect(raiz.getPropertyValue("--tema-verde")).toBe("");
    fireEvent.change(campo, { target: { value: "#1F5B45" } });
    expect(raiz.getPropertyValue("--tema-verde")).not.toBe("");
    expect(screen.getByRole("status")).toHaveTextContent("Cor escura demais");
  });
});
