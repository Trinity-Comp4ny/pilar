import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FICHA_SOBRADO, insumosProntos, resultadoDoSobrado } from "@/test/estimativaFixtures";
import type { Ficha } from "@/schemas/estimativaObra";
import { ItensDaObra } from "./ItensDaObra";
import { GRUPOS, quantidadeNaFicha, resumoDosItens } from "./itensCatalogo";

const insumos = insumosProntos();

function abrir(ficha: Ficha, atualizar = vi.fn(), ins: typeof insumos = insumos, premissas: unknown = {}) {
  render(
    <ItensDaObra
      ficha={ficha}
      atualizar={atualizar}
      erros={{}}
      insumos={ins}
      premissas={premissas as never}
      resultado={resultadoDoSobrado()}
    />
  );
  return atualizar;
}

describe("ItensDaObra: formulário agrupado", () => {
  it("cada grupo é uma seção e marcenaria, elevador e lazer não se misturam", () => {
    abrir(FICHA_SOBRADO);
    for (const titulo of [
      "Marcenaria e móveis planejados",
      "Elevador",
      "Lazer",
      "Paisagismo",
      "Instalações especiais",
    ]) {
      expect(screen.getByRole("region", { name: titulo })).toBeInTheDocument();
    }
    expect(screen.queryByRole("region", { name: "Marcenaria e circulação" })).not.toBeInTheDocument();
  });

  it("explica o kWp", () => {
    abrir(FICHA_SOBRADO);
    expect(screen.getByText(/quilowatt-pico/)).toBeInTheDocument();
  });

  it("elevador só aparece em padrão alto, ou quando já está incluído", () => {
    const { unmount } = render(<></>);
    unmount();
    abrir({ ...FICHA_SOBRADO, padrao: "normal" });
    expect(screen.queryByRole("region", { name: "Elevador" })).not.toBeInTheDocument();
  });

  it("elevador já incluído continua visível no padrão normal, para poder ser tirado", () => {
    abrir({ ...FICHA_SOBRADO, padrao: "normal", elevador: true });
    expect(screen.getByRole("region", { name: "Elevador" })).toBeInTheDocument();
  });

  it("campo de m² de item que não é piscina grava em itens, e o da piscina em piscina", async () => {
    const user = userEvent.setup();
    const atualizar = abrir({ ...FICHA_SOBRADO, itens: {} });
    const deck = screen.getByRole("region", { name: "Lazer" }).querySelector("#item-deck") as HTMLInputElement;
    await user.type(deck, "40");
    expect(atualizar).toHaveBeenLastCalledWith("itens", { deck: 40 });
    const piscina = screen.getByRole("region", { name: "Lazer" }).querySelector("#item-piscina") as HTMLInputElement;
    await user.type(piscina, "5");
    expect(atualizar).toHaveBeenLastCalledWith("piscina", expect.any(Number));
  });

  it("incluir um serviço novo grava em itens", async () => {
    const user = userEvent.setup();
    const atualizar = abrir({ ...FICHA_SOBRADO, itens: {} });
    await user.click(screen.getByRole("button", { name: /Lareira/ }));
    expect(atualizar).toHaveBeenLastCalledWith("itens", { lareira: 1 });
  });
});

describe("origem do preço de cada item", () => {
  const comAc12 = { ...FICHA_SOBRADO, itens: { ac12: 2 } };

  it("valor da tabela da empresa mostra o preço por aparelho", () => {
    const ins = { ...insumos, ajustes: { adicionais: { ac12: { valor_unitario: 2600 } } } };
    abrir(comAc12, vi.fn(), ins);
    expect(screen.getByText(/R\$\s*2\.600 por aparelho/)).toBeInTheDocument();
  });

  it("valor informado pela pessoa vale antes de todos", () => {
    abrir(comAc12, vi.fn(), insumos, { valores: { ac12: { valor_unitario: 3100 } } });
    expect(screen.getByText("valor informado por você")).toBeInTheDocument();
  });

  it("preço do SINAPI na UF aparece por aparelho", () => {
    const ins = {
      ...insumos,
      precosSinapi: [
        {
          codigo: 103247,
          uf: "SP" as const,
          regime: "onerado" as const,
          mes_base: "2026-09-01",
          valor: 2516.7,
          origem: "CC" as const,
          descricao: "Split 12.000 BTU",
          unidade: "UN",
        },
      ],
    };
    abrir(comAc12, vi.fn(), ins);
    expect(screen.getByText(/R\$\s*2\.517 por aparelho/)).toBeInTheDocument();
  });
});

describe("itensCatalogo", () => {
  it("resumo cita a área dos itens medidos em m² e os serviços incluídos", () => {
    const linhas = resumoDosItens({ ...FICHA_SOBRADO, itens: { deck: 40, spda: 1, fv: 6 } });
    expect(linhas).toContain("deck, 40 m²");
    expect(linhas).toContain("spda (para-raios) e aterramento");
    expect(linhas).toContain("6 kWp de energia solar");
  });

  it("quantidade na ficha lê de itens quando o item não tem campo próprio", () => {
    const lareira = GRUPOS.flatMap((g) => g.itens).find((i) => i.id === "lareira");
    if (!lareira) throw new Error("Sem lareira");
    expect(quantidadeNaFicha(lareira, { ...FICHA_SOBRADO, itens: { lareira: 1 } })).toBe(1);
    expect(quantidadeNaFicha(lareira, { ...FICHA_SOBRADO, itens: {} })).toBe(0);
  });
});
