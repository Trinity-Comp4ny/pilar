import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { AmbienteSalvo } from "@/pages/obras/lib/avancoPorAmbiente";
import type { Planta } from "@/pages/obras/lib/planta";
import { PlantaViewer } from "./PlantaViewer";

const quadrado = (x: number): [number, number][] => [
  [x, 0],
  [x + 4, 0],
  [x + 4, 4],
  [x, 4],
];
const planta: Planta = {
  obra: "o1",
  pavs: [
    {
      nome: "térreo",
      base: [[0, 0, 12, 0]],
      comodos: [
        { n: "Cozinha", a: 16, x: 2, y: 2, poly: [quadrado(0)] },
        { n: "Banho", a: 16, x: 6, y: 2, poly: [quadrado(4)] },
        { n: "Sala", a: 16, x: 10, y: 2 },
      ],
      rotas: [],
      equip: [],
      pilares: [],
      vigas: [],
      fontes: [],
    },
  ],
};
const salvo = (nome: string, x: number, prontas: string[]): AmbienteSalvo => ({
  pavimento: "térreo",
  nome_lido: nome,
  x,
  y: 2,
  nome,
  obra_ambiente_etapa: prontas.map((etapa) => ({ etapa, situacao: "pronta" })),
});
const TODAS = ["alvenaria", "instalacoes", "contrapiso", "revestimento", "pintura"];
const marcados = [salvo("Cozinha", 2, TODAS.slice(0, 3)), salvo("Banho", 6, TODAS)];

describe("avanço por ambiente na planta", () => {
  beforeAll(() => {
    // o Select do Radix usa estas duas, que o jsdom não tem
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.scrollIntoView = () => {};
  });

  it("com marcação abre no avanço, e o botão volta para a área", () => {
    render(<PlantaViewer planta={planta} nomes={marcados} />);
    const svg = within(screen.getByRole("img"));
    expect(svg.getByText("60%")).toBeInTheDocument();
    expect(svg.getByText("Pronto")).toBeInTheDocument();
    expect(screen.getByText("1 de 3 ambientes prontos")).toBeInTheDocument();
    expect(screen.getByText(/1 sem marcação/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Avanço" }));
    expect(svg.queryByText("60%")).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Avanço por ambiente" })).not.toBeInTheDocument();
  });

  it("sem marcação abre como antes; quem só lê não vê o botão", () => {
    const { rerender } = render(<PlantaViewer planta={planta} />);
    expect(screen.queryByRole("button", { name: "Avanço" })).not.toBeInTheDocument();
    rerender(<PlantaViewer planta={planta} onMarcar={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Avanço" })).toHaveAttribute("aria-pressed", "false");
  });

  it("marca a etapa do ambiente escolhido na lista, com o ambiente como foi lido", async () => {
    const onMarcar = vi.fn().mockResolvedValue(undefined);
    render(<PlantaViewer planta={planta} nomes={marcados} onMarcar={onMarcar} />);
    fireEvent.click(screen.getByRole("button", { name: /Cozinha/ }));
    const pintura = screen.getByRole("combobox", { name: "Situação: Pintura" });
    expect(pintura).toHaveTextContent("A fazer");
    fireEvent.keyDown(pintura, { key: "ArrowDown" });
    fireEvent.click(await screen.findByRole("option", { name: "Em execução" }));
    await waitFor(() =>
      expect(onMarcar).toHaveBeenCalledWith(
        "térreo",
        expect.objectContaining({ n: "Cozinha", x: 2 }),
        "pintura",
        "em_execucao"
      )
    );
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Situação: Pintura" })).toBeEnabled());
  });

  it("só leitura mostra a situação sem campo para mudar", () => {
    render(<PlantaViewer planta={planta} nomes={marcados} />);
    fireEvent.click(screen.getByRole("button", { name: /Cozinha/ }));
    const detalhe = within(screen.getByRole("region", { name: "Detalhes da seleção" }));
    expect(detalhe.getAllByText("Pronta")).toHaveLength(3);
    expect(detalhe.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("avisa da marcação que a planta atual não tem mais", () => {
    render(<PlantaViewer planta={planta} nomes={[...marcados, salvo("Depósito", 40, ["alvenaria"])]} />);
    expect(screen.getByText(/Depósito \(térreo, 20%\)/)).toBeInTheDocument();
  });
});
