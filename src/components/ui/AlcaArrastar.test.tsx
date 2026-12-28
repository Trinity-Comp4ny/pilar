import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { AlcaArrastar } from "./AlcaArrastar";

function montar(aoFechar: () => void, props: ComponentProps<typeof AlcaArrastar> = {}) {
  return render(
    <SheetPrimitive.Root open onOpenChange={(o) => !o && aoFechar()}>
      <SheetPrimitive.Portal>
        <SheetPrimitive.Content aria-describedby={undefined} data-testid="painel">
          <SheetPrimitive.Title>t</SheetPrimitive.Title>
          <AlcaArrastar {...props} />
        </SheetPrimitive.Content>
      </SheetPrimitive.Portal>
    </SheetPrimitive.Root>
  );
}

describe("AlcaArrastar", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, "vibrate", { value: vi.fn(), configurable: true });
  });
  afterEach(() => vi.useRealTimers());

  const alca = () => screen.getByTestId("painel").querySelector("[aria-hidden]") as HTMLElement;

  it("arrasto longo fecha o sheet", async () => {
    const fechar = vi.fn();
    montar(fechar);
    const painel = screen.getByTestId("painel");
    painel.getBoundingClientRect = () => ({ height: 300 }) as DOMRect;
    fireEvent.pointerDown(alca(), { pointerType: "touch", pointerId: 1, clientY: 0 });
    fireEvent.pointerMove(alca(), { pointerType: "touch", pointerId: 1, clientY: 200 });
    fireEvent.pointerUp(alca(), { pointerType: "touch", pointerId: 1 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(fechar).toHaveBeenCalled();
  });

  it("arrasto curto volta ao lugar", () => {
    const fechar = vi.fn();
    montar(fechar);
    const painel = screen.getByTestId("painel");
    painel.getBoundingClientRect = () => ({ height: 300 }) as DOMRect;
    fireEvent.pointerDown(alca(), { pointerType: "touch", pointerId: 1, clientY: 0 });
    fireEvent.pointerMove(alca(), { pointerType: "touch", pointerId: 1, clientY: 20 });
    fireEvent.pointerUp(alca(), { pointerType: "touch", pointerId: 1 });
    expect(painel.style.transform).toBe("");
    expect(fechar).not.toHaveBeenCalled();
  });

  it("mouse não arrasta", () => {
    montar(vi.fn());
    fireEvent.pointerDown(alca(), { pointerType: "mouse", clientY: 0 });
    fireEvent.pointerMove(alca(), { pointerType: "mouse", clientY: 200 });
    expect(screen.getByTestId("painel").style.transform).toBe("");
  });

  const arrastar = (ate: number) => {
    fireEvent.pointerDown(alca(), { pointerType: "touch", pointerId: 1, clientY: 0 });
    fireEvent.pointerMove(alca(), { pointerType: "touch", pointerId: 1, clientY: ate });
    fireEvent.pointerUp(alca(), { pointerType: "touch", pointerId: 1 });
  };

  it.each([
    { expandido: false, ate: -100, pede: true },
    { expandido: true, ate: 100, pede: false },
  ])("folha de dois tamanhos: de expandido=$expandido, arrastar $ate pede $pede", ({ expandido, ate, pede }) => {
    const fechar = vi.fn();
    const onExpandir = vi.fn();
    montar(fechar, { expandido, onExpandir });
    arrastar(ate);
    expect(onExpandir).toHaveBeenCalledWith(pede);
    expect(screen.getByTestId("painel").style.transform).toBe("");
    expect(fechar).not.toHaveBeenCalled();
  });

  it("folha recolhida arrastada bem para baixo fecha", async () => {
    const fechar = vi.fn();
    const onExpandir = vi.fn();
    montar(fechar, { expandido: false, onExpandir });
    screen.getByTestId("painel").getBoundingClientRect = () => ({ height: 300 }) as DOMRect;
    arrastar(200);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(fechar).toHaveBeenCalled();
    expect(onExpandir).not.toHaveBeenCalled();
  });
});
