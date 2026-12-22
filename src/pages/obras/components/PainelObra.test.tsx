import { useContext } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { PainelDaPaginaProvider } from "@/components/menu/PainelDaPagina";
import { PainelDaPaginaContext } from "@/components/menu/painelDaPaginaContext";
import { PainelObra } from "./PainelObra";

vi.mock("@/components/ui/sidebar", () => ({ useSidebar: () => ({ state: "expanded", isMobile: false }) }));

function Menu() {
  const { ocupado, setEl } = useContext(PainelDaPaginaContext);
  return ocupado ? <div ref={setEl} /> : null;
}

function Rota() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}

describe("PainelObra", () => {
  it("mostra a obra, o avanço e só as seções liberadas; o grupo vazio some", async () => {
    render(
      <MemoryRouter initialEntries={["/obras/o-1"]}>
        <PainelDaPaginaProvider>
          <Menu />
          <PainelObra
            nome="Casa Jardins"
            projeto="Projeto Jardins"
            avanco={40}
            secaoAtiva="timeline"
            secoes={["timeline", "diario", "cronograma"]}
          />
          <Rota />
        </PainelDaPaginaProvider>
      </MemoryRouter>
    );
    expect(screen.getByText("Projeto Jardins")).toBeInTheDocument();
    expect(screen.getByText("40%")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Todas as obras" })).toHaveAttribute("href", "/obras");
    expect(screen.getByRole("link", { name: "Visão geral" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("link", { name: "Cotações" })).not.toBeInTheDocument();
    expect(screen.queryByText("Custos")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: "Diário" }));
    expect(screen.getByRole("status")).toHaveTextContent("/obras/o-1?tab=diario");
  });
});
