import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ListaViva } from "./ListaViva";
import { Recolhivel } from "./Recolhivel";

type Animacao = { onfinish: (() => void) | null; cancel: () => void; finished: Promise<void>; terminar: () => void };
let animacoes: (Animacao & { el: Element })[] = [];
const reduzir = vi.hoisted(() => ({ sim: false }));
vi.mock("@/components/motion/useRouteEnter", () => ({ reduzMovimento: () => reduzir.sim }));

beforeEach(() => {
  animacoes = [];
  reduzir.sim = false;
  // O jsdom não tem layout: cada filho ocupa 10 px, na ordem.
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
    const irmaos = [...(this.parentElement?.children ?? [])].filter((e) => !e.hasAttribute("data-despedida"));
    return irmaos.indexOf(this) * 10;
  });
  vi.spyOn(HTMLElement.prototype, "offsetParent", "get").mockReturnValue(document.body);
  Element.prototype.animate = function (this: Element) {
    let terminar = () => {};
    const finished = new Promise<void>((r) => (terminar = r));
    const a = { el: this, onfinish: null, cancel: vi.fn(), finished, terminar };
    animacoes.push(a);
    return a as unknown as Animation;
  };
});
afterEach(() => {
  vi.restoreAllMocks();
  delete (Element.prototype as Partial<Element>).animate;
});

const lista = (ids: string[], extra = {}) => (
  <ListaViva as="ul" {...extra}>
    {ids.map((i) => (
      <li key={i}>{i}</li>
    ))}
  </ListaViva>
);
const copias = () => document.querySelectorAll("[data-despedida]");

describe("ListaViva", () => {
  it("quem sai se despede fora da leitura de tela; quem fica desliza", async () => {
    const { rerender } = render(lista(["a", "b", "c"]));
    rerender(lista(["a", "c"]));
    expect(copias()).toHaveLength(1);
    expect(copias()[0]).toHaveAttribute("aria-hidden", "true");
    expect(screen.getAllByRole("listitem").map((e) => e.textContent)).toEqual(["a", "c"]);
    expect(animacoes.map((a) => a.el.textContent)).toEqual(["b", "c"]);
    await act(async () => animacoes[0].terminar());
    expect(copias()).toHaveLength(0);
  });

  it("não se mexe quando os itens são os mesmos, no filtro ou no arraste", () => {
    const { rerender } = render(lista(["a", "b", "c", "d", "e"]));
    rerender(lista(["a", "b", "c", "d", "e"]));
    rerender(lista(["a"]));
    rerender(lista(["a", "b"], { arrastando: true }));
    rerender(lista(["b"]));
    expect(animacoes).toHaveLength(0);
  });

  it("movimento reduzido troca direto", () => {
    reduzir.sim = true;
    const { rerender } = render(lista(["a", "b"]));
    rerender(lista(["b"]));
    expect(animacoes).toHaveLength(0);
    expect(copias()).toHaveLength(0);
  });
});

describe("Recolhivel", () => {
  it("aberto desde o começo não anima; fechado não deixa nada na página", () => {
    const { container, rerender } = render(<Recolhivel aberto>oi</Recolhivel>);
    expect(animacoes).toHaveLength(0);
    rerender(<Recolhivel aberto={false} />);
    expect(container).toHaveTextContent("oi");
    act(() => animacoes[0].onfinish?.());
    expect(container).toBeEmptyDOMElement();
  });

  it("reabrir no meio do fechamento não some com o conteúdo", () => {
    const { container, rerender } = render(<Recolhivel aberto>oi</Recolhivel>);
    rerender(<Recolhivel aberto={false}>oi</Recolhivel>);
    rerender(<Recolhivel aberto>oi</Recolhivel>);
    expect(animacoes[0].onfinish).toBeNull();
    act(() => animacoes[1].onfinish?.());
    expect(container).toHaveTextContent("oi");
  });
});
