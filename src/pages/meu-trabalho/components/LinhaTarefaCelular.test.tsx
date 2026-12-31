import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ItemTrabalho } from "../useItensTrabalho";
import { LinhaTarefaCelular } from "./LinhaTarefaCelular";

// O gesto real, sem o carregamento sob demanda (que só existe em tela de toque).
vi.mock("@/components/mobile/SwipeRow", async () => ({
  SwipeRow: (await import("@/components/mobile/SwipeRowImpl")).SwipeRowImpl,
}));

const item = (p: Partial<ItemTrabalho> = {}) =>
  ({
    key: "tarefa:1",
    tipo: "tarefa",
    id: "1",
    titulo: "Revisar",
    status: "a_fazer",
    prioridade: "media",
    prazo: "2020-01-10",
    obraCaminho: null,
    projetoNome: "Torre",
    responsaveis: [{ id: "p", nome: "Ana" }],
    ...p,
  }) as ItemTrabalho;

function setup(p: Partial<Parameters<typeof LinhaTarefaCelular>[0]> = {}) {
  const fns = { onAbrir: vi.fn(), onConcluir: vi.fn(), onExcluir: vi.fn() };
  render(<LinhaTarefaCelular item={item()} podeAlterar arrastavel {...fns} {...p} />);
  return fns;
}

/** Arrasta a partir do título; `espera` é o tempo (ms) com o dedo parado antes de mexer. */
function deslizar(dx: number, espera = 0) {
  const titulo = screen.getByText("Revisar");
  const el = (titulo.closest(".touch-pan-y") ?? titulo) as HTMLElement;
  const toque = { pointerType: "touch", pointerId: 1, clientY: 10 };
  const evento = (tipo: "pointerDown" | "pointerMove", x: number, t: number) => {
    const e = createEvent[tipo](el, { ...toque, clientX: x });
    Object.defineProperty(e, "timeStamp", { value: t });
    fireEvent(el, e);
  };
  evento("pointerDown", 200, 1000);
  evento("pointerMove", 200 + dx, 1000 + espera);
  fireEvent.pointerUp(el, toque);
}

describe("LinhaTarefaCelular", () => {
  it("direita conclui, esquerda pede exclusão", () => {
    const f = setup();
    deslizar(120);
    expect(f.onConcluir).toHaveBeenCalledTimes(1);
    deslizar(-120);
    expect(f.onExcluir).toHaveBeenCalledTimes(1);
  });

  it("dedo parado antes de mexer é arraste, não deslize", () => {
    const f = setup();
    deslizar(120, 400);
    deslizar(-120, 400);
    expect(f.onConcluir).not.toHaveBeenCalled();
    expect(f.onExcluir).not.toHaveBeenCalled();
  });

  it("sem arraste na lista (por prazo), o dedo parado não anula o deslize", () => {
    const f = setup({ arrastavel: false });
    deslizar(120, 400);
    expect(f.onConcluir).toHaveBeenCalled();
  });

  it("concluída não conclui de novo; sem permissão não há gesto", () => {
    const f = setup({ item: item({ status: "concluida" }) });
    deslizar(120);
    expect(f.onConcluir).not.toHaveBeenCalled();
  });

  it("sem permissão o deslize não faz nada", () => {
    const f = setup({ podeAlterar: false });
    deslizar(120);
    deslizar(-120);
    expect(f.onConcluir).not.toHaveBeenCalled();
    expect(f.onExcluir).not.toHaveBeenCalled();
  });

  it("o menu segue como caminho sem gesto", async () => {
    const user = userEvent.setup();
    const f = setup();
    await user.click(screen.getByRole("button", { name: "Ações da tarefa" }));
    await user.click(screen.getByRole("menuitem", { name: "Concluir" }));
    expect(f.onConcluir).toHaveBeenCalled();
    expect(f.onAbrir).not.toHaveBeenCalled();
  });
});
