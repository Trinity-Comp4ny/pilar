import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { ArrasteDasAbas } from "./ArrasteDasAbas";

const haptico = vi.hoisted(() => vi.fn());
vi.mock("@/lib/haptico", () => ({ haptico }));

/** Barra de 3 abas de 100 px cada, como a de baixo no celular. */
function montar() {
  const nav = document.body.appendChild(document.createElement("nav"));
  nav.innerHTML = '<span class="vidro-lente"></span>' + "<button data-aba></button>".repeat(3);
  nav.getBoundingClientRect = () => ({ left: 0, width: 300 }) as DOMRect;
  const cliques = Array.from(nav.querySelectorAll("button"), (b) => {
    const clique = vi.fn();
    b.addEventListener("click", clique);
    return clique;
  });
  const tela = render(<ArrasteDasAbas barra={{ current: nav }} />);
  const dedo = (tipo: string, x = 0) => nav.dispatchEvent(new MouseEvent(tipo, { clientX: x, bubbles: true }));
  const lente = nav.querySelector<HTMLElement>(".vidro-lente")!;
  return { nav, cliques, dedo, lente, tela };
}

describe("ArrasteDasAbas", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => (document.body.innerHTML = ""));

  it("a lente segue o dedo e, ao soltar, abre a aba de baixo dele", () => {
    const { nav, cliques, dedo, lente } = montar();
    dedo("pointerdown", 50);
    dedo("pointermove", 150);
    expect(nav.dataset.arrastando).toBe("true");
    expect(lente.style.getPropertyValue("--lente-arrasto")).toBe("1");
    dedo("pointermove", 290);
    expect(haptico).toHaveBeenCalledWith("leve");
    dedo("pointerup", 290);
    expect(cliques[2]).toHaveBeenCalledOnce();
    expect(nav.dataset.arrastando).toBeUndefined();
    expect(lente.style.getPropertyValue("--lente-arrasto")).toBe("");
  });

  it("toque simples ou tremida não vira arrasto", () => {
    const { nav, cliques, dedo } = montar();
    dedo("pointermove", 200);
    dedo("pointerdown", 50);
    dedo("pointermove", 53);
    dedo("pointerup", 53);
    expect(nav.dataset.arrastando).toBeUndefined();
    cliques.forEach((c) => expect(c).not.toHaveBeenCalled());
  });

  it("gesto cancelado não abre nada; o clique segue valendo", () => {
    const { nav, cliques, dedo } = montar();
    dedo("pointerdown", 50);
    dedo("pointermove", 250);
    dedo("pointercancel");
    dedo("pointerup");
    cliques.forEach((c) => expect(c).not.toHaveBeenCalled());
    nav.querySelector("button")!.click();
    expect(cliques[0]).toHaveBeenCalledOnce();
  });

  it("ao desmontar, para de ouvir a barra", () => {
    const { nav, dedo, tela } = montar();
    tela.unmount();
    dedo("pointerdown", 50);
    dedo("pointermove", 250);
    expect(nav.dataset.arrastando).toBeUndefined();
  });
});
