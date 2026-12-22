import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const h = vi.hoisted(() => ({ data: undefined as unknown }));
vi.mock("@/pages/obras/hooks/useAlertasClima", () => ({ usePrevisao: () => ({ data: h.data }) }));

import { horaDaChuva } from "@/pages/obras/lib/clima";
import { ClimaHoje } from "./ClimaHoje";

const hora = (quando: string, chuvaProb: number, code = 1) => ({
  hora: quando,
  code,
  temp: 20,
  chuvaProb,
  chuvaMm: 0,
  ehDia: true,
});

describe("ClimaHoje", () => {
  it("diz a hora da chuva de hoje e ignora a de amanhã", () => {
    expect(horaDaChuva([hora("2026-12-22T09:00", 10), hora("2026-12-22T14:00", 70)], "2026-12-22")).toBe("14h");
    expect(horaDaChuva([hora("2026-12-23T14:00", 90)], "2026-12-22")).toBeNull();
    expect(horaDaChuva([hora("2026-12-22T08:00", 0, 61)], "2026-12-22")).toBe("8h");
  });

  it("mostra a temperatura com e sem chuva, e some sem previsão", () => {
    const { rerender, container } = render(<ClimaHoje latitude={null} longitude={null} />);
    expect(container).toBeEmptyDOMElement();
    h.data = { atual: { temp: 27 }, dias: [{ data: "2026-12-22" }], horas: [hora("2026-12-22T14:00", 70)] };
    rerender(<ClimaHoje latitude={-22} longitude={-49} />);
    expect(screen.getByText("Hoje 27°, chuva às 14h")).toBeInTheDocument();
    h.data = { atual: { temp: 27 }, dias: [{ data: "2026-12-22" }], horas: [] };
    rerender(<ClimaHoje latitude={-22} longitude={-49} />);
    expect(screen.getByText("Hoje 27°, sem chuva prevista")).toBeInTheDocument();
  });
});
