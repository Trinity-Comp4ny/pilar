import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Toaster } from "@/components/ui/sonner";
import { conquista, noPrazo } from "./conquista";

describe("conquista", () => {
  it("mostra o título, os fatos que existem e a coluna se erguendo", async () => {
    render(<Toaster />);
    act(() => conquista("Proposta aceita", ["Construtora Horizonte", null, "R$ 84.000,00"]));
    const aviso = (await screen.findByText("Proposta aceita")).closest("[data-sonner-toast]")!;
    expect(aviso).toHaveTextContent("Construtora Horizonte · R$ 84.000,00");
    expect(aviso.querySelectorAll(".pilar-mark--draw")).toHaveLength(1);
    expect(aviso.querySelector("svg.pilar-mark")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("noPrazo", () => {
  const hoje = new Date(2026, 11, 22, 23, 30);
  it("vale no próprio dia e antes dele", () => {
    expect(noPrazo("2026-12-22", hoje)).toBe("Dentro do prazo");
    expect(noPrazo("2027-01-10T00:00:00", hoje)).toBe("Dentro do prazo");
  });
  it("cala quando atrasou ou não há previsão", () => {
    expect(noPrazo("2026-12-21", hoje)).toBeNull();
    expect(noPrazo(null, hoje)).toBeNull();
  });
});
