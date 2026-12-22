import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import ObrasPage from "./index";

/**
 * Nova obra (SPEC 136, BEZ-24): com a estimativa ligada na empresa o menu oferece os dois caminhos; sem ela abre o formulário
 * da obra direto, como sempre.
 */

let podeEstimar = true;

const { navegar } = vi.hoisted(() => ({ navegar: vi.fn() }));
vi.mock("react-router-dom", async (original) => ({
  ...(await original<typeof import("react-router-dom")>()),
  useNavigate: () => navegar,
}));

vi.mock("@/hooks/usePendenciasObras", () => ({ usePendenciasObras: () => ({ data: undefined }) }));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ can: (f: string) => (f === "estimativa_obra" ? podeEstimar : true) }),
}));
vi.mock("@/hooks/usePageTitle", () => ({ usePageTitle: vi.fn() }));
vi.mock("@/pages/obras/hooks/useObras", () => ({
  useObras: () => ({ data: [], isLoading: false, isError: false }),
  useUpdateObra: () => ({ mutate: vi.fn() }),
}));
vi.mock("@/pages/obras/hooks/useResumoCustoObras", () => ({ useResumoCustoObras: () => ({ data: new Map() }) }));
vi.mock("@/pages/obras/hooks/useSituacaoCampo", () => ({ useSituacaoCampo: () => ({ data: undefined }) }));
vi.mock("./components/FluxosObraDialog", () => ({ FluxosObraDialog: () => null }));
vi.mock("./components/ObraFormDialog", () => ({
  ObraFormDialog: ({ open }: { open: boolean }) => (open ? <div role="dialog">Formulário da obra</div> : null),
}));
vi.mock("@/components/PilarPage", () => ({
  PilarPage: ({
    primaryAction,
    children,
  }: {
    primaryAction?: {
      label: string;
      onClick: () => void;
      opcoes?: { label: string; onClick: () => void }[];
    };
    children: ReactNode;
  }) => (
    <main>
      {primaryAction && <button onClick={primaryAction.onClick}>{primaryAction.label}</button>}
      {primaryAction?.opcoes?.map((o) => (
        <button key={o.label} onClick={o.onClick}>
          {o.label}
        </button>
      ))}
      {children}
    </main>
  ),
}));

const abrir = () =>
  render(
    <MemoryRouter>
      <ObrasPage />
    </MemoryRouter>
  );

beforeEach(() => {
  podeEstimar = true;
});

describe("ObrasPage: nova obra", () => {
  it("com a estimativa, o menu oferece os dois caminhos, sem modal no meio", async () => {
    const user = userEvent.setup();
    abrir();
    expect(screen.getAllByRole("button", { name: /^Começar/ }).map((b) => b.textContent)).toEqual([
      "Começar com estimativa",
      "Começar em branco",
      "Começar com estimativa",
    ]);
    await user.click(screen.getByRole("button", { name: "Começar em branco" }));
    expect(await screen.findByText("Formulário da obra")).toBeInTheDocument();
  });

  it("começar com estimativa leva ao assistente", async () => {
    const user = userEvent.setup();
    abrir();
    await user.click(screen.getAllByRole("button", { name: "Começar com estimativa" })[0]);
    expect(navegar).toHaveBeenCalledWith("/obras/estimativas/nova");
    expect(screen.queryByText("Formulário da obra")).not.toBeInTheDocument();
  });

  it("sem a estimativa, abre o formulário da obra direto", async () => {
    podeEstimar = false;
    const user = userEvent.setup();
    abrir();
    await user.click(screen.getAllByRole("button", { name: "Nova obra" })[0]);
    expect(await screen.findByText("Formulário da obra")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Começar/ })).not.toBeInTheDocument();
  });
});
