import { render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { direcaoDaRota, marcarDirecaoDaAba } from "./direcao";
import { useReordenar } from "./useReordenar";

describe("direção da troca de tela", () => {
  it.each([
    ["/gestao/clientes", "/gestao/clientes/123", "frente"],
    ["/gestao/clientes/123", "/gestao/clientes", "volta"],
    ["/gestao/clientes", "/gestao/leads", "irma"],
    ["/projetos", "/obras", "irma"],
    ["/", "/projetos", "irma"],
    ["/obra", "/obras/1", "irma"],
  ])("%s → %s = %s", (de, para, esperado) => {
    expect(direcaoDaRota(de, para)).toBe(esperado);
  });

  it("a aba entra pelo lado para onde a pessoa foi", () => {
    marcarDirecaoDaAba(["a", "b", "c"], "a", "c");
    expect(document.documentElement.dataset.abaDirecao).toBe("frente");
    marcarDirecaoDaAba(["a", "b", "c"], "c", "b");
    expect(document.documentElement.dataset.abaDirecao).toBe("volta");
  });
});

describe("useReordenar", () => {
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetTop");
  afterEach(() => {
    if (original) Object.defineProperty(HTMLElement.prototype, "offsetTop", original);
  });

  function Lista({ ordem }: { ordem: string[] }) {
    const ref = useRef<HTMLDivElement>(null);
    useReordenar(ref, ordem);
    return (
      <div ref={ref}>
        {ordem.map((id) => (
          <p key={id} data-linha={id} />
        ))}
      </div>
    );
  }

  it("só desliza quem mudou de lugar, a partir da posição antiga", () => {
    Object.defineProperty(HTMLElement.prototype, "offsetTop", {
      configurable: true,
      get(this: HTMLElement) {
        return Array.from(this.parentElement?.children ?? []).indexOf(this) * 40;
      },
    });
    const animate = vi.fn();
    const antigo = Element.prototype.animate;
    Element.prototype.animate = animate;
    try {
      const tela = render(<Lista ordem={["a", "b", "c"]} />);
      const { container } = tela;
      expect(animate).not.toHaveBeenCalled();
      expect(container.firstChild).not.toHaveAttribute("data-assentada");
      tela.rerender(<Lista ordem={["b", "a", "c"]} />);
      expect(container.firstChild).toHaveAttribute("data-assentada", "true");
      expect(animate.mock.calls.map(([q]) => q[0].transform)).toEqual(["translateY(40px)", "translateY(-40px)"]);
    } finally {
      Element.prototype.animate = antigo;
    }
  });
});
