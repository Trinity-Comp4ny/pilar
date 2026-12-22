import { useState } from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FilterSelect } from "./FilterBar";
import { FiltrosAgrupados } from "./FiltrosAgrupados";
import { resumoDaSelecao } from "./filterStyles";

function Barra() {
  const [origem, setOrigem] = useState("todas");
  const [fase, setFase] = useState("Projeto");
  return (
    <FiltrosAgrupados
      onLimparTudo={() => {
        setOrigem("todas");
        setFase("todas");
      }}
      filtros={[
        {
          id: "origem",
          ativo: origem !== "todas" && `Origem: ${origem}`,
          onLimpar: () => setOrigem("todas"),
          controle: (
            <FilterSelect
              label="Origem"
              value={origem}
              emptyValue="todas"
              onChange={setOrigem}
              options={[
                { value: "todas", label: "Todas" },
                { value: "Site", label: "Site" },
              ]}
            />
          ),
        },
        {
          id: "fase",
          ativo: fase !== "todas" && `Fase: ${fase}`,
          onLimpar: () => setFase("todas"),
          controle: <span>controle da fase</span>,
        },
      ]}
    />
  );
}

describe("FiltrosAgrupados", () => {
  it("fora do botão só aparece o filtro em uso, e o x dele o tira", async () => {
    const user = userEvent.setup();
    render(<Barra />);
    expect(screen.getByRole("button", { name: /^Filtros/ })).toHaveTextContent("1");
    expect(screen.queryByRole("button", { name: /Origem/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Tirar filtro Fase: Projeto" }));
    expect(screen.queryByRole("button", { name: /Fase/ })).not.toBeInTheDocument();
  });

  it("escolher dentro do botão filtra sem fechar os outros controles", async () => {
    const user = userEvent.setup();
    render(<Barra />);
    await user.click(screen.getByRole("button", { name: /^Filtros/ }));
    await user.click(screen.getByRole("button", { name: "Origem" }));
    await user.click(await screen.findByText("Site"));
    expect(screen.getByText("controle da fase")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(await screen.findByRole("button", { name: "Tirar filtro Origem: Site" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Filtros/ })).toHaveTextContent("2");
  });
});

describe("resumoDaSelecao", () => {
  const nome = (v: string) => ({ a: "Alta" })[v];
  it.each([
    [[], null],
    [["a"], "Prioridade: Alta"],
    [["zz"], "Prioridade: zz"],
    [["a", "b"], "Prioridade (2)"],
  ])("%j vira %s", (selecionados, esperado) => {
    expect(resumoDaSelecao("Prioridade", selecionados, nome)).toBe(esperado);
  });
});
