import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AgendasEquipe } from "./AgendasEquipe";

const ana = { usuarioId: "u1", nome: "Ana Souza", compartilhamento: "detalhes" as const };
const bia = { usuarioId: "u2", nome: "Bia Lima", compartilhamento: "ocupado" as const };

function setup(over = {}) {
  const props = {
    disponiveis: [ana, bia],
    selecionados: [],
    onAdicionar: vi.fn(),
    onRemover: vi.fn(),
    onToggle: vi.fn(),
    ...over,
  };
  render(<AgendasEquipe {...props} />);
  return props;
}

describe("AgendasEquipe", () => {
  it("adiciona uma pessoa pela busca", () => {
    const p = setup();
    fireEvent.click(screen.getByText("Adicionar pessoa"));
    fireEvent.change(screen.getByLabelText("Buscar pessoa da equipe"), { target: { value: "bia" } });
    expect(screen.queryByText("Ana Souza")).toBeNull();
    fireEvent.click(screen.getByText("Bia Lima"));
    expect(p.onAdicionar).toHaveBeenCalledWith(bia);
  });

  it("avisa quando ninguém compartilha", () => {
    setup({ disponiveis: [] });
    fireEvent.click(screen.getByText("Adicionar pessoa"));
    expect(screen.getByText(/Ninguém deixou a agenda visível/)).toBeTruthy();
  });

  it("mostra, oculta e remove quem já foi adicionado", () => {
    const p = setup({ selecionados: [{ usuarioId: "u1", nome: "Ana Souza", cor: 0, visivel: true }] });
    fireEvent.click(screen.getByLabelText("Mostrar a agenda de Ana Souza"));
    expect(p.onToggle).toHaveBeenCalledWith("u1", false);
    fireEvent.click(screen.getByLabelText("Tirar Ana Souza da agenda"));
    expect(p.onRemover).toHaveBeenCalledWith("u1");
  });

  it("marca quem deixou de compartilhar", () => {
    setup({ disponiveis: [], selecionados: [{ usuarioId: "u9", nome: "Caio", cor: 1, visivel: true }] });
    expect(screen.getByText("(deixou de compartilhar)")).toBeTruthy();
  });
});
