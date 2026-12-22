import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ligarAtalhosDeLetra } from "@/lib/teclado";
import { useAtalhoDeTecla } from "./useAtalhoDeTecla";

function Tela({ acao, janela }: { acao?: () => void; janela?: boolean }) {
  useAtalhoDeTecla("n", acao);
  return (
    <>
      <input aria-label="campo" />
      {janela && <div role="dialog" data-state="open" />}
    </>
  );
}

afterEach(() => ligarAtalhosDeLetra(true));

describe("useAtalhoDeTecla", () => {
  it("dispara com a letra, sem modificador", () => {
    const acao = vi.fn();
    render(<Tela acao={acao} />);
    fireEvent.keyDown(document.body, { key: "n" });
    fireEvent.keyDown(document.body, { key: "n", ctrlKey: true });
    fireEvent.keyDown(document.body, { key: "x" });
    expect(acao).toHaveBeenCalledTimes(1);
  });

  it("não dispara digitando, com janela aberta nem desligado", () => {
    const acao = vi.fn();
    const { rerender } = render(<Tela acao={acao} />);
    fireEvent.keyDown(screen.getByLabelText("campo"), { key: "n" });
    rerender(<Tela acao={acao} janela />);
    fireEvent.keyDown(document.body, { key: "n" });
    rerender(<Tela acao={acao} />);
    ligarAtalhosDeLetra(false);
    fireEvent.keyDown(document.body, { key: "n" });
    expect(acao).not.toHaveBeenCalled();
  });

  it("sem ação fica inerte", () => {
    render(<Tela />);
    expect(fireEvent.keyDown(document.body, { key: "n" })).toBe(true);
  });
});
