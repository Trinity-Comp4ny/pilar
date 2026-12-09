import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PlantaViewer } from "./PlantaViewer";
import type { Planta } from "@/pages/obras/lib/planta";

const planta: Planta = {
  obra: "o1",
  pavs: [
    {
      nome: "térreo",
      base: [[0, 0, 10, 0]],
      comodos: [
        {
          n: "Sala",
          a: 14.6,
          x: 3,
          y: 2,
          poly: [
            [
              [0, 0],
              [5, 0],
              [5, 3],
              [0, 3],
            ],
          ],
        },
        {
          n: "Hall",
          am: 1.2,
          x: 8,
          y: 2,
          poly: [
            [
              [6, 0],
              [7, 0],
              [7, 1],
              [6, 1],
            ],
          ],
        },
      ],
      rotas: [
        {
          s: "esgoto",
          p: [
            [0, 0],
            [4, 0],
          ],
        },
        {
          s: "eletroduto piso",
          p: [
            [1, 1],
            [2, 2],
          ],
        },
      ],
      equip: [],
      pilares: [
        {
          n: "P1",
          poly: [
            [0, 0],
            [0.2, 0],
            [0.2, 0.2],
          ],
        },
      ],
      vigas: [
        {
          n: "V1",
          p: [
            [0, 0],
            [5, 0],
          ],
        },
      ],
      fontes: [],
    },
  ],
};

const viewBox = () => screen.getByRole("img").getAttribute("viewBox");

describe("PlantaViewer", () => {
  beforeEach(() => {
    // jsdom não mede layout nem captura ponteiro
    Element.prototype.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 400,
        height: 300,
        right: 400,
        bottom: 300,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    Element.prototype.setPointerCapture = () => {};
  });

  it("aproxima, afasta e enquadra de volta", () => {
    render(<PlantaViewer planta={planta} />);
    const inicial = viewBox();
    fireEvent.click(screen.getByRole("button", { name: "Aproximar" }));
    expect(viewBox()).not.toBe(inicial);
    fireEvent.click(screen.getByRole("button", { name: "Afastar" }));
    fireEvent.click(screen.getByRole("button", { name: "Enquadrar" }));
    expect(viewBox()).toBe(inicial);
  });

  it("zoom pela roda e arraste movem a vista", () => {
    render(<PlantaViewer planta={planta} />);
    const svg = screen.getByRole("img");
    const inicial = viewBox();
    fireEvent.wheel(svg, { deltaY: -100, clientX: 10, clientY: 10 });
    const aproximado = viewBox();
    expect(aproximado).not.toBe(inicial);
    fireEvent.pointerDown(svg, { pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(svg, { pointerId: 1, clientX: 30, clientY: 40 });
    fireEvent.pointerUp(svg, { pointerId: 1 });
    expect(viewBox()).not.toBe(aproximado);
  });

  it("liga e desliga camada, e mostra a área do ambiente tocado", () => {
    render(<PlantaViewer planta={planta} />);
    const eletrica = screen.getByRole("button", { name: "Elétrica" });
    expect(eletrica).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(eletrica);
    expect(eletrica).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(eletrica);
    expect(eletrica).toHaveAttribute("aria-pressed", "true");

    const caminhos = document.querySelectorAll("path.cursor-pointer");
    fireEvent.click(caminhos[0]);
    expect(screen.getByText("Área no projeto")).toBeInTheDocument();
    expect(screen.getByText(/14,60? m²/, { selector: "dd" })).toBeInTheDocument();
    fireEvent.click(caminhos[1]);
    expect(screen.getByText("Só medida no desenho")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(screen.queryByText("Área no projeto")).not.toBeInTheDocument();
  });

  it("não desenha nada sem pavimento com planta", () => {
    const { container } = render(<PlantaViewer planta={{ obra: "o1", pavs: [] }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
