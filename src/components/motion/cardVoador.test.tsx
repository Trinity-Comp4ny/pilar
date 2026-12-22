import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render as renderizar, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { useAbrirCard, useAcomodar, useNomeDaLista, usePouso } from "./cardVoador";

const animate = vi.fn(function (this: Element) {
  return { onfinish: null } as unknown as Animation;
});
const animados = () => animate.mock.contexts as unknown as Element[];

const render = (ui: React.ReactElement) => renderizar(ui, { wrapper: MemoryRouter });
const decolar = (id: string) => fireEvent.click(screen.getAllByRole("button", { name: `abrir ${id}` }).at(-1)!);

const Lista = ({ pronta = true }: { pronta?: boolean }) => {
  const abrir = useAbrirCard();
  useAcomodar(pronta);
  return (
    <div data-card data-testid="card">
      <span data-voa="p1">Residência Silva</span>
      <button onClick={() => abrir("/projetos/p1", "p1", "Residência Silva")}>abrir p1</button>
    </div>
  );
};
const Detalhe = ({ id = "p1" }: { id?: string }) => {
  usePouso(id);
  return (
    <div data-cabecalho>
      <h1 aria-current="page">Residência Silva</h1>
    </div>
  );
};

beforeEach(() => {
  animate.mockClear();
  Element.prototype.animate = animate as unknown as Element["animate"];
  // jsdom não calcula caixas: visível é quem não está dentro de um bloco `hidden`.
  Element.prototype.getClientRects = function () {
    return (this.closest("[hidden]") ? [] : [{}]) as unknown as DOMRectList;
  };
  globalThis.CSS ??= {} as typeof CSS;
  CSS.escape ??= (s: string) => s;
});
afterEach(() => vi.unstubAllGlobals());

describe("card que vira cabeçalho", () => {
  it("abre a rota levando o nome para o cabeçalho", () => {
    const Tela = () => <output>{`${useLocation().pathname} ${useNomeDaLista()}`}</output>;
    const { container } = render(
      <>
        <Lista />
        <Tela />
      </>
    );
    decolar("p1");
    expect(container.querySelector("output")?.textContent).toBe("/projetos/p1 Residência Silva");
  });

  it("leva o nome até o título, abre o fundo do card e o retira ao sair", () => {
    const lista = render(<Lista />);
    animate.mockClear();
    decolar("p1");
    lista.unmount();
    const { container, unmount } = render(<Detalhe />);
    expect(animados().map((e) => e.tagName)).toEqual(["H1", "DIV"]);
    const faixa = container.querySelector("[data-cabecalho]")!;
    expect(faixa.querySelector('[aria-hidden="true"]')).not.toBeNull();
    unmount();
    expect(faixa.querySelector('[aria-hidden="true"]')).toBeNull();
  });

  it("mede o card visível, não a cópia escondida do outro tamanho de tela", () => {
    const { container, unmount } = render(
      <>
        <div hidden>
          <Lista />
        </div>
        <Lista />
      </>
    );
    const [escondido, visivel] = container.querySelectorAll<HTMLElement>("[data-voa]");
    const medir = vi.fn(() => new DOMRect(40, 300, 100, 20));
    escondido.getBoundingClientRect = vi.fn(() => new DOMRect());
    visivel.getBoundingClientRect = medir;
    animate.mockClear();
    decolar("p1");
    unmount();
    render(<Detalhe />);
    const [quadros] = animate.mock.calls[0] as unknown as [Keyframe[]];
    expect(quadros[0].transform).toContain("translate(40px, 300px)");
  });

  it("não anima em link direto nem quando abre outro item", () => {
    render(<Detalhe />);
    const lista = render(<Lista pronta={false} />);
    decolar("p1");
    lista.unmount();
    render(<Detalhe id="p2" />);
    expect(animate).not.toHaveBeenCalled();
  });

  it("na volta, o card aberto se acomoda uma vez só", () => {
    render(<Detalhe />).unmount();
    const { rerender } = render(<Lista pronta={false} />);
    expect(animate).not.toHaveBeenCalled();
    rerender(<Lista />);
    expect(animados().map((e) => e.getAttribute("data-testid"))).toEqual(["card"]);
    rerender(<Lista pronta={false} />);
    rerender(<Lista />);
    expect(animate).toHaveBeenCalledTimes(1);
  });

  it("com movimento reduzido, nada voa", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    const lista = render(<Lista />);
    decolar("p1");
    lista.unmount();
    render(<Detalhe />);
    expect(animate).not.toHaveBeenCalled();
  });
});
