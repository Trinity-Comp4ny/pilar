import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfirmDialog } from "./ConfirmDialog";

function montar(props: Partial<React.ComponentProps<typeof ConfirmDialog>> = {}) {
  const onConfirm = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <ConfirmDialog
      open
      onOpenChange={onOpenChange}
      onConfirm={onConfirm}
      title="Excluir o projeto Vale Verde?"
      description="O registro sai da lista."
      confirmText="Excluir"
      {...props}
    />
  );
  return { onConfirm, onOpenChange };
}

describe("ConfirmDialog", () => {
  it("mantém fechamento padrão para os usos existentes", async () => {
    const user = userEvent.setup();
    const { onConfirm, onOpenChange } = montar();
    const dialogo = screen.getByRole("alertdialog", { name: "Excluir o projeto Vale Verde?" });

    await user.click(within(dialogo).getByRole("button", { name: "Excluir" }));

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("aguarda o chamador quando closeOnConfirm é false", async () => {
    const user = userEvent.setup();
    const { onConfirm, onOpenChange } = montar({ closeOnConfirm: false });

    await user.click(screen.getByRole("button", { name: "Excluir" }));

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("cancelar não confirma a operação", async () => {
    const user = userEvent.setup();
    const { onConfirm, onOpenChange } = montar({ closeOnConfirm: false });

    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("preserva o nome acessível e não fecha nem confirma enquanto está carregando", () => {
    const { onConfirm, onOpenChange } = montar({ loading: true, closeOnConfirm: false });
    const dialogo = screen.getByRole("alertdialog");
    const confirmar = within(dialogo).getByRole("button", { name: "Excluir" });

    expect(confirmar).toBeDisabled();
    expect(confirmar).toHaveAttribute("aria-busy", "true");
    expect(within(dialogo).getByRole("button", { name: "Cancelar" })).toBeDisabled();

    fireEvent.click(confirmar);
    fireEvent.keyDown(dialogo, { key: "Escape" });

    expect(onConfirm).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(dialogo).toBeInTheDocument();
  });
});
