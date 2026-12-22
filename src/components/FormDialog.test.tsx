import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, fireEvent } from "@testing-library/react";
import { FormDialog } from "./FormDialog";

const { track } = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ analytics: { track } }));

beforeEach(() => track.mockClear());

function setup(props: Partial<React.ComponentProps<typeof FormDialog>> = {}) {
  const onSubmit = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <FormDialog open onOpenChange={onOpenChange} title="Novo fornecedor" onSubmit={onSubmit} {...props}>
      <input aria-label="nome" />
    </FormDialog>
  );
  return { onSubmit, onOpenChange };
}

describe("FormDialog", () => {
  it("renderiza título e footer padrão", () => {
    setup();
    expect(screen.getByRole("heading", { name: "Novo fornecedor" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeInTheDocument();
  });

  it("dispara onSubmit ao enviar o formulário", () => {
    const { onSubmit } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("trava os botões quando isPending", () => {
    setup({ isPending: true });
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
  });

  it("aceita rótulos e variante custom", () => {
    setup({ submitLabel: "Excluir", submitVariant: "destructive" });
    expect(screen.getByRole("button", { name: "Excluir" })).toBeInTheDocument();
  });

  it("mede abandono só quando a pessoa mexeu em campo e fechou à mão", () => {
    setup();
    expect(track).toHaveBeenCalledWith("formulario_aberto", { rotulo: "Novo fornecedor" });
    fireEvent.change(screen.getByLabelText("nome"), { target: { value: "Fornecedor X" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(track).toHaveBeenLastCalledWith("formulario_abandonado", {
      rotulo: "Novo fornecedor",
      campos_mexidos: 1,
      tentou_salvar: false,
    });
    // O que foi digitado nunca vai no evento.
    expect(JSON.stringify(track.mock.calls)).not.toContain("Fornecedor X");
  });

  it("fechar sem mexer ou salvar não é abandono", () => {
    const { rerender } = render(
      <FormDialog open onOpenChange={vi.fn()} title="Novo cliente" onSubmit={vi.fn()}>
        <input aria-label="nome" />
      </FormDialog>
    );
    fireEvent.change(screen.getByLabelText("nome"), { target: { value: "a" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    rerender(
      <FormDialog open={false} onOpenChange={vi.fn()} title="Novo cliente" onSubmit={vi.fn()}>
        <input aria-label="nome" />
      </FormDialog>
    );
    expect(track.mock.calls.map(([evento]) => evento)).toEqual(["formulario_aberto", "formulario_enviado"]);

    track.mockClear();
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(track.mock.calls.map(([evento]) => evento)).toEqual(["formulario_aberto"]);
  });

  it("conteúdo maior que o modal prende o rodapé; modal que cabe fica como é", () => {
    let medir = () => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(cb: () => void) {
          medir = cb;
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
    setup();
    const modal = screen.getByRole("dialog");
    const rodape = screen.getByRole("button", { name: "Salvar" }).parentElement!;
    act(() => medir());
    expect(rodape).not.toHaveClass("md:sticky");
    Object.defineProperty(modal, "scrollHeight", { value: 900, configurable: true });
    act(() => medir());
    expect(rodape).toHaveClass("md:sticky");
    vi.unstubAllGlobals();
  });
});
