import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useBarraVisivel } from "./useBarraVisivel";

describe("useBarraVisivel", () => {
  afterEach(() => vi.unstubAllGlobals());

  const comAreaVisivel = (altura: number) => {
    const vv = Object.assign(new EventTarget(), { height: window.innerHeight });
    vi.stubGlobal("visualViewport", vv);
    const hook = renderHook(() => useBarraVisivel());
    act(() => {
      vv.height = altura;
      vv.dispatchEvent(new Event("resize"));
    });
    return hook;
  };

  it("fica fixa na rolagem", () => {
    const el = document.body.appendChild(document.createElement("div"));
    const hook = renderHook(() => useBarraVisivel());
    for (const topo of [100, 400]) {
      el.scrollTop = topo;
      act(() => void el.dispatchEvent(new Event("scroll")));
    }
    expect(hook.result.current).toBe(true);
    el.remove();
  });

  it("some com o teclado aberto", () => {
    expect(comAreaVisivel(window.innerHeight * 0.5).result.current).toBe(false);
  });
});
