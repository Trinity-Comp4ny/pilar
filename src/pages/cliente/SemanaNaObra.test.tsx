import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { dataLocalIso } from "@/lib/registrosObra";
import { SemanaNaObra } from "./SemanaNaObra";

const dia = (n: number) => dataLocalIso(new Date(Date.now() - n * 86400000));
const registro = (id: string, data: string, texto: string | null) => ({ id, data, texto, num_fotos: 1 });

const montar = (p: Partial<React.ComponentProps<typeof SemanaNaObra>> = {}) =>
  render(
    <SemanaNaObra
      registros={[]}
      diario={[]}
      fotosPorRegistro={{}}
      urlPorFoto={{}}
      resumo={{ carregando: false, texto: null }}
      onVerTudo={vi.fn()}
      {...p}
    />
  );

describe("SemanaNaObra", () => {
  it("sem nada liberado não aparece", () => {
    expect(montar().container).toBeEmptyDOMElement();
  });

  it("mostra só textos e fotos dos últimos sete dias", () => {
    const onVerTudo = vi.fn();
    montar({
      onVerTudo,
      registros: [registro("a", dia(1), "Banho impermeabilizado"), registro("b", dia(20), "Demolição")],
      diario: [
        {
          id: "d",
          data: dia(2),
          clima: null,
          atividades: "Reboco",
          fotos: [
            { id: "f1", path: "p" },
            { id: "f2", path: "p" },
          ],
        },
      ],
      fotosPorRegistro: { a: ["https://foto/a"], b: ["https://foto/b"] },
      urlPorFoto: { f1: "https://foto/f1" },
    });
    expect(screen.getByText("Banho impermeabilizado · Reboco")).toBeInTheDocument();
    expect(screen.getAllByRole("img").map((i) => i.getAttribute("src"))).toEqual(["https://foto/a", "https://foto/f1"]);
    fireEvent.click(screen.getByRole("button", { name: "Ver tudo" }));
    expect(onVerTudo).toHaveBeenCalled();
  });

  it("usa o resumo da semana quando ele chega e espera por ele", () => {
    const registros = [registro("a", dia(0), "Registro cru")];
    const { rerender } = montar({ registros, resumo: { carregando: true, texto: null } });
    expect(screen.queryByText("Registro cru")).not.toBeInTheDocument();
    rerender(
      <SemanaNaObra
        registros={registros}
        diario={[]}
        fotosPorRegistro={{}}
        urlPorFoto={{}}
        resumo={{ carregando: false, texto: "Semana de laje." }}
        onVerTudo={vi.fn()}
      />
    );
    expect(screen.getByText("Semana de laje.")).toBeInTheDocument();
  });

  it("semana parada diz que não houve registro, sem repetir o antigo", () => {
    montar({ registros: [registro("b", "2026-01-05", "Demolição")], resumo: { carregando: false, texto: "Velho" } });
    expect(screen.getByText("Nenhum registro nos últimos 7 dias. O último foi em 05/01/2026.")).toBeInTheDocument();
    expect(screen.queryByText("Velho")).not.toBeInTheDocument();
  });
});
