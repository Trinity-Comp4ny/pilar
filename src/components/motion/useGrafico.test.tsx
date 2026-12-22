import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useGrafico } from "./useGrafico";

const reduzir = vi.hoisted(() => ({ sim: false }));
vi.mock("@/components/motion/useRouteEnter", () => ({ reduzMovimento: () => reduzir.sim }));

beforeEach(() => {
  reduzir.sim = false;
});

const abrir = (id: string, dados: unknown[]) => {
  const r = renderHook(({ i, d }) => useGrafico(i, d).serie.isAnimationActive, { initialProps: { i: id, d: dados } });
  return { ...r, com: (d: unknown[], i = id) => (r.rerender({ i, d }), r.result.current) };
};

describe("useGrafico", () => {
  it("se desenha na primeira vez e chega pronto na volta", () => {
    const a = abrir("a", [{ n: 1 }]);
    expect(a.result.current).toBe(true);
    a.unmount();
    expect(abrir("a", [{ n: 1 }]).result.current).toBe(false);
  });

  it("na volta, só se move quando o valor muda, e segue se movendo depois", () => {
    abrir("b", [{ n: 1 }]).unmount();
    const b = abrir("b", [{ n: 1 }]);
    expect(b.com([{ n: 1 }])).toBe(false);
    expect(b.com([{ n: 2 }])).toBe(true);
    expect(b.com([{ n: 1 }])).toBe(true);
  });

  it("vazio enquanto carrega não gasta a estreia nem conta como mudança", () => {
    abrir("c", []).unmount();
    const c = abrir("c", []);
    expect(c.com([{ n: 1 }])).toBe(true);
    c.unmount();
    const volta = abrir("c", []);
    expect(volta.com([{ n: 1 }])).toBe(false);
  });

  it("trocar de gráfico no mesmo lugar dá a cada um a sua estreia", () => {
    const d = abrir("d", [{ n: 1 }]);
    expect(d.com([{ n: 9 }], "e")).toBe(true);
    expect(d.com([{ n: 1 }], "d")).toBe(false);
  });

  it("movimento reduzido mostra o estado final", () => {
    reduzir.sim = true;
    expect(abrir("f", [{ n: 1 }]).result.current).toBe(false);
  });
});
