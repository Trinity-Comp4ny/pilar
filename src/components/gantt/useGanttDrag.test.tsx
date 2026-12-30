// Depois de soltar, a barra tem que ficar na posição nova enquanto salva: antes
// ela voltava para a data antiga até a releitura chegar.
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { toIso } from "@/lib/cronograma";
import { useGanttDrag } from "./useGanttDrag";

const dia = (d: number) => new Date(2026, 0, d);
const base = { start: dia(5), end: dia(10) };

function montar(onCommit: Parameters<typeof useGanttDrag<string>>[0]["onCommit"]) {
  const elemento = document.createElement("div");
  // 100 dias em 1000px: cada dia são 10px.
  Object.defineProperty(elemento, "offsetWidth", { value: 1000 });
  const ref = { current: elemento };
  return renderHook(() =>
    useGanttDrag<string>({
      timelineStart: dia(1),
      timelineEnd: dia(101),
      zoom: "months",
      enabled: true,
      timelineRef: ref,
      scrollRef: ref,
      onCommit,
    })
  );
}

type Hook = ReturnType<typeof montar>["result"];

async function esticar(result: Hook, dias: number) {
  act(() => result.current.startDrag(0, "a", "right", base));
  act(() => void document.dispatchEvent(new MouseEvent("mousemove", { clientX: dias * 10 })));
  await act(async () => void document.dispatchEvent(new MouseEvent("mouseup")));
}

const fim = (result: Hook) => toIso(result.current.getBarGeometry("a", base)!.end);

function adiado() {
  let resolver!: () => void;
  let rejeitar!: (e: Error) => void;
  const promessa = new Promise<void>((ok, erro) => {
    resolver = ok;
    rejeitar = erro;
  });
  return { promessa, resolver, rejeitar };
}

describe("useGanttDrag ao soltar", () => {
  it("mantém a barra na data nova até o salvamento terminar", async () => {
    const salvar = adiado();
    const { result } = montar(() => salvar.promessa);
    await esticar(result, 3);
    expect(fim(result)).toBe("2026-01-13");
    expect(result.current.isDragging).toBe(false);

    await act(async () => salvar.resolver());
    // Terminou: quem manda volta a ser o dado recebido.
    expect(fim(result)).toBe("2026-01-10");
  });

  it("mostra as datas ajustadas pela tela antes de salvar", async () => {
    const { result } = montar(async (_k, _d, exibir) => {
      exibir({ start: dia(5), end: dia(12) });
      await new Promise(() => {});
    });
    await esticar(result, 3);
    expect(fim(result)).toBe("2026-01-12");
  });

  it("um salvamento antigo não derruba o arraste mais novo", async () => {
    const primeiro = adiado();
    const segundo = adiado();
    const onCommit = vi.fn().mockReturnValueOnce(primeiro.promessa).mockReturnValueOnce(segundo.promessa);
    const { result } = montar(onCommit);
    await esticar(result, 3);
    await esticar(result, 2);
    // O segundo arraste parte de onde a barra estava na tela.
    expect(fim(result)).toBe("2026-01-15");

    await act(async () => primeiro.resolver());
    expect(fim(result)).toBe("2026-01-15");
  });
});
