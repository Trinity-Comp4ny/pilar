import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ConfirmDialog } from "./ConfirmDialog";

const abrir = (props: Partial<React.ComponentProps<typeof ConfirmDialog>>) =>
  render(
    <ConfirmDialog
      open
      onOpenChange={vi.fn()}
      onConfirm={vi.fn()}
      title="Excluir obra?"
      description="Sai da lista."
      {...props}
    />
  );

describe("ConfirmDialog", () => {
  it("ao apagar, o título leva o nome e o botão repete o verbo", () => {
    abrir({ itemName: "Casa Lima" });
    expect(screen.getByRole("heading", { name: "Excluir obra “Casa Lima”?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Excluir" })).toBeInTheDocument();
  });

  it("título sem interrogação ganha uma; o texto do botão pode ser trocado", () => {
    abrir({ title: "Remover usuário", confirmText: "Tirar acesso" });
    expect(screen.getByRole("heading", { name: "Remover usuário?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tirar acesso" })).toBeInTheDocument();
  });

  it("nome longo fica acima da descrição, fora do título", () => {
    const nome = "a".repeat(61);
    abrir({ title: "Apagar comentário?", itemName: nome });
    expect(screen.getByRole("heading", { name: "Apagar comentário?" })).toBeInTheDocument();
    expect(screen.getByText(`“${nome}”`)).toBeInTheDocument();
  });

  it("outras ações mantêm o título e o botão Confirmar", () => {
    abrir({ title: "Aprovar esta proposta?", itemName: "Proposta 12" });
    expect(screen.getByRole("heading", { name: "Aprovar esta proposta?" })).toBeInTheDocument();
    expect(screen.getByText("“Proposta 12”")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar" })).toBeInTheDocument();
  });
});
