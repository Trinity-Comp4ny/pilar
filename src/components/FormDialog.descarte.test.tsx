import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FormDialog } from "./FormDialog";

vi.mock("@/lib/analytics", () => ({ analytics: { track: vi.fn() } }));

const PERGUNTA = "Descartar alterações?";

function Tela({ salvarFecha = true, ...props }: { salvarFecha?: boolean; semAvisoDeDescarte?: boolean }) {
  const [open, setOpen] = useState(true);
  const [escolha, setEscolha] = useState(false);
  const [linhas, setLinhas] = useState(["a"]);
  return (
    <FormDialog
      open={open}
      onOpenChange={setOpen}
      title="Novo item"
      onSubmit={() => salvarFecha && setOpen(false)}
      {...props}
    >
      <input aria-label="nome" defaultValue="Antigo" />
      <button type="button" aria-pressed={escolha} onClick={() => setEscolha(!escolha)}>
        Urgente
      </button>
      {linhas.map((l) => (
        <button key={l} type="button" aria-label={`Remover ${l}`} onClick={() => setLinhas([])}>
          x
        </button>
      ))}
    </FormDialog>
  );
}

const aberto = () => screen.queryByRole("heading", { name: "Novo item" });
const pergunta = () => screen.queryByText(PERGUNTA);

describe("FormDialog › alterações não salvas", () => {
  it("sem mudança, Cancelar e Esc fecham direto", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Tela />);
    await user.click(screen.getByLabelText("nome"));
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(aberto()).not.toBeInTheDocument();
    unmount();

    render(<Tela />);
    await user.keyboard("{Escape}");
    expect(pergunta()).not.toBeInTheDocument();
    expect(aberto()).not.toBeInTheDocument();
  });

  it("digitou: Esc pergunta; continuar mantém o texto e descartar fecha", async () => {
    const user = userEvent.setup();
    render(<Tela />);
    await user.type(screen.getByLabelText("nome"), " novo");
    await user.keyboard("{Escape}");
    await user.click(await screen.findByRole("button", { name: "Continuar editando" }));
    expect(screen.getByLabelText("nome")).toHaveValue("Antigo novo");
    await user.click(screen.getAllByRole("button", { name: "Fechar" })[1]);
    await user.click(await screen.findByRole("button", { name: "Descartar alterações" }));
    expect(aberto()).not.toBeInTheDocument();
  });

  it("digitar e voltar ao valor original não pergunta", async () => {
    const user = userEvent.setup();
    render(<Tela />);
    await user.type(screen.getByLabelText("nome"), "x{Backspace}");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(aberto()).not.toBeInTheDocument();
  });

  it.each(["Urgente", "Remover a"])("escolha sem campo (%s) também conta", async (botao) => {
    const user = userEvent.setup();
    render(<Tela />);
    await user.click(screen.getByRole("button", { name: botao }));
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(pergunta()).toBeInTheDocument();
  });

  it("salvar não pergunta", async () => {
    const user = userEvent.setup();
    render(<Tela />);
    await user.type(screen.getByLabelText("nome"), "x");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(pergunta()).not.toBeInTheDocument();
    expect(aberto()).not.toBeInTheDocument();
  });

  it("semAvisoDeDescarte fecha direto mesmo com mudança", async () => {
    const user = userEvent.setup();
    render(<Tela semAvisoDeDescarte />);
    await user.type(screen.getByLabelText("nome"), "x");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(aberto()).not.toBeInTheDocument();
  });
});
