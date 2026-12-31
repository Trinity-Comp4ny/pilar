import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { KanbanCard } from "./KanbanCard";
import { KanbanCardToque, KanbanMobile } from "./KanbanMobile";

const irPara = vi.fn();
const editar = vi.fn();

const montar = () =>
  render(
    <KanbanMobile
      ariaLabel="Quadro de teste"
      colunas={[
        {
          id: "c1",
          titulo: "A fazer",
          cor: "#000000",
          quantidade: 1,
          acoes: { primeira: true, ultima: false, onEditar: editar, onMover: vi.fn() },
          rodape: <button type="button">Adicionar aqui</button>,
          children: (
            <KanbanCardToque id="a" onExtremo={irPara}>
              <KanbanCard title="Card A" />
            </KanbanCardToque>
          ),
        },
      ]}
    />
  );

describe("KanbanMobile: coluna e card", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("menu da coluna e rodapé aparecem no celular", async () => {
    montar();
    expect(screen.getByRole("button", { name: "Adicionar aqui" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ações da coluna" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /Editar/ }));
    expect(editar).toHaveBeenCalled();
  });

  it("recolhe a coluna, lembra no aparelho e expande de volta", async () => {
    const primeira = montar();
    await userEvent.click(screen.getByRole("button", { name: "Recolher coluna A fazer" }));
    expect(screen.queryByText("Card A")).not.toBeInTheDocument();
    primeira.unmount();

    montar();
    await userEvent.click(screen.getByRole("button", { name: "Expandir coluna A fazer, 1" }));
    expect(screen.getByText("Card A")).toBeInTheDocument();
  });

  it("o menu do card manda para o topo e para o fim", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Mais opções" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /topo/ }));
    await userEvent.click(screen.getByRole("button", { name: "Mais opções" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /fim/ }));
    expect(irPara.mock.calls).toEqual([["topo"], ["fim"]]);
  });
});
