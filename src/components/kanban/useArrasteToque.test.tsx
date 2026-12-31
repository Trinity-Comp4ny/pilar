import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KanbanCardToque, KanbanMobile } from "./KanbanMobile";
import { ESPERA_MS, PRIMEIRA_PASSADA_MS } from "./useArrasteToque";

const toque = (x: number, y: number) => ({ touches: [{ clientX: x, clientY: y }] });

function quadro(onMover?: (id: string, coluna: string) => void, onClick = vi.fn()) {
  render(
    <KanbanMobile
      ariaLabel="Quadro"
      onMover={onMover}
      colunas={[
        {
          id: "a",
          titulo: "A fazer",
          cor: "bg-muted",
          quantidade: 1,
          children: (
            <KanbanCardToque id="c1">
              <button onClick={onClick}>Card</button>
              <button aria-haspopup="menu">Menu</button>
            </KanbanCardToque>
          ),
        },
        { id: "b", titulo: "Feito", cor: "bg-muted", quantidade: 0, children: null },
      ]}
    />
  );
  return { onClick, trilho: screen.getByRole("group", { name: "A fazer, 1" }).parentElement! };
}

/** jsdom não tem layout: as colunas ocupam 0–150 e 160–300 px. */
const posicionarColunas = () => {
  for (const [nome, left, right] of [
    ["A fazer, 1", 0, 150],
    ["Feito, 0", 160, 300],
  ] as const) {
    screen.getByRole("group", { name: nome }).getBoundingClientRect = () => ({ left, right }) as DOMRect;
  }
};

describe("arraste por toque no quadro do celular", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("segura, leva a outra coluna e solta: move o card sem abrir", () => {
    const onMover = vi.fn();
    const { onClick } = quadro(onMover);
    const card = screen.getByText("Card");
    fireEvent.touchStart(card, toque(100, 300));
    act(() => void vi.advanceTimersByTime(ESPERA_MS));
    expect(document.querySelector("[data-fantasma]")).not.toBeNull();
    posicionarColunas();
    // Abaixo da coluna vazia: vale a posição horizontal.
    fireEvent.touchMove(card, toque(200, 900));
    fireEvent.touchEnd(card);
    fireEvent.click(card);
    expect(onMover).toHaveBeenCalledWith("c1", "b", null);
    expect(onClick).not.toHaveBeenCalled();
    expect(document.querySelector("[data-fantasma]")).toBeNull();
  });

  it("soltar na própria coluna não move", () => {
    const onMover = vi.fn();
    quadro(onMover);
    const card = screen.getByText("Card");
    fireEvent.touchStart(card, toque(100, 300));
    act(() => void vi.advanceTimersByTime(ESPERA_MS));
    posicionarColunas();
    fireEvent.touchMove(card, toque(120, 300));
    fireEvent.touchEnd(card);
    expect(onMover).not.toHaveBeenCalled();
  });

  it("deslizar antes da espera é rolagem, não arraste", () => {
    quadro(vi.fn());
    const card = screen.getByText("Card");
    fireEvent.touchStart(card, toque(100, 300));
    fireEvent.touchMove(card, toque(60, 300));
    act(() => void vi.advanceTimersByTime(ESPERA_MS));
    expect(document.querySelector("[data-fantasma]")).toBeNull();
  });

  it("parado na lateral da tela passa de coluna", () => {
    const { trilho } = quadro(vi.fn());
    const [a, b] = [screen.getByRole("group", { name: "A fazer, 1" }), screen.getByRole("group", { name: "Feito, 0" })];
    Object.defineProperty(a, "offsetLeft", { value: 16 });
    Object.defineProperty(b, "offsetLeft", { value: 350 });
    trilho.scrollTo = vi.fn();
    const card = screen.getByText("Card");
    fireEvent.touchStart(card, toque(100, 300));
    act(() => void vi.advanceTimersByTime(ESPERA_MS));
    fireEvent.touchMove(card, toque(window.innerWidth - 10, 300));
    act(() => void vi.advanceTimersByTime(PRIMEIRA_PASSADA_MS));
    expect(trilho.scrollTo).toHaveBeenCalledWith({ left: 334, behavior: "smooth" });
    fireEvent.touchCancel(card);
    expect(document.querySelector("[data-fantasma]")).toBeNull();
  });

  it("não levanta pelo menu do card nem sem permissão de mover", () => {
    quadro(vi.fn());
    fireEvent.touchStart(screen.getByText("Menu"), toque(100, 300));
    act(() => void vi.advanceTimersByTime(ESPERA_MS));
    expect(document.querySelector("[data-fantasma]")).toBeNull();
  });

  it("sem onMover o toque não arrasta", () => {
    quadro();
    fireEvent.touchStart(screen.getByText("Card"), toque(100, 300));
    act(() => void vi.advanceTimersByTime(ESPERA_MS));
    expect(document.querySelector("[data-fantasma]")).toBeNull();
  });
});

describe("vaga onde o card vai cair", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const lista = (onMover: (id: string, coluna: string, antesDe: string | null) => void) => {
    render(
      <KanbanMobile
        ariaLabel="Quadro"
        onMover={onMover}
        colunas={[
          {
            id: "a",
            titulo: "A fazer",
            cor: "bg-muted",
            quantidade: 3,
            children: ["c1", "c2", "c3"].map((id) => (
              <KanbanCardToque key={id} id={id}>
                <span>{id}</span>
              </KanbanCardToque>
            )),
          },
        ]}
      />
    );
    const coluna = screen.getByRole("group", { name: "A fazer, 3" });
    coluna.getBoundingClientRect = () => ({ left: 0, right: 300 }) as DOMRect;
    // Um card a cada 100 px.
    ["c1", "c2", "c3"].forEach((id, i) => {
      screen.getByText(id).parentElement!.getBoundingClientRect = () =>
        ({ top: i * 100, height: 80, left: 0, width: 300 }) as DOMRect;
    });
    // Referência antes de levantar: o card no ar é uma cópia com o mesmo texto.
    const primeiro = screen.getByText("c1");
    fireEvent.touchStart(primeiro, toque(100, 40));
    act(() => void vi.advanceTimersByTime(ESPERA_MS));
    return primeiro;
  };

  it("abre entre os cards e solta na segunda posição da mesma coluna", () => {
    const onMover = vi.fn();
    const card = lista(onMover);
    fireEvent.touchMove(card, toque(100, 200));
    const vaga = document.querySelector("[data-vaga]")!;
    expect(vaga.previousElementSibling?.textContent).toBe("c2");
    fireEvent.touchEnd(card);
    expect(onMover).toHaveBeenCalledWith("c1", "a", "c3");
    expect(document.querySelector("[data-vaga]")).toBeNull();
  });

  it("levar ao fim da coluna solta por último", () => {
    const onMover = vi.fn();
    const card = lista(onMover);
    fireEvent.touchMove(card, toque(100, 600));
    fireEvent.touchEnd(card);
    expect(onMover).toHaveBeenCalledWith("c1", "a", null);
  });

  it("soltar onde já estava não move", () => {
    const onMover = vi.fn();
    const card = lista(onMover);
    fireEvent.touchMove(card, toque(100, 60));
    fireEvent.touchEnd(card);
    expect(onMover).not.toHaveBeenCalled();
  });
});
