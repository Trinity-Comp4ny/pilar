import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Lead } from "@/hooks/useLeads";
import { ProximoPasso } from "./ProximoPasso";

const lead = { id: "l1", nome: "Log Sul", status: "Em contato" } as Lead;
const sugestao = { passo: "Ligar para retomar", em: "2026-12-15", porque: "Último registro em 02/12/2026: x" };
const montar = (canEdit = true) => {
  const onSalvar = vi.fn();
  render(<ProximoPasso lead={lead} canEdit={canEdit} onSalvar={onSalvar} onConcluir={vi.fn()} sugestao={sugestao} />);
  return { onSalvar, user: userEvent.setup() };
};

describe("ProximoPasso com sugestão", () => {
  it("usar grava o passo e a data sugeridos", async () => {
    const { onSalvar, user } = montar();
    expect(screen.getByText(sugestao.porque)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Usar sugestão" }));
    expect(onSalvar).toHaveBeenCalledWith({ proximo_passo: "Ligar para retomar", proximo_passo_em: "2026-12-15" });
  });

  it("dispensar só guarda a data; definir outro abre o formulário", async () => {
    const { onSalvar, user } = montar();
    await user.click(screen.getByRole("button", { name: "Dispensar" }));
    expect(onSalvar).toHaveBeenCalledWith({ sugestao_dispensada_em: expect.any(String) });
    await user.click(screen.getByRole("button", { name: "Definir outro" }));
    expect(screen.getByLabelText("O que fazer")).toBeInTheDocument();
  });

  it("quem só lê não vê sugestão", () => {
    montar(false);
    expect(screen.queryByText(/Sugestão/)).not.toBeInTheDocument();
  });
});
