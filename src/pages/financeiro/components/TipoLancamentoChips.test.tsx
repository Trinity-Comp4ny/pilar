import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TipoLancamentoChips, type NovoLancamentoEscolha } from "./TipoLancamentoChips";

describe("TipoLancamentoChips", () => {
  it.each<[NovoLancamentoEscolha, string, string]>([
    ["despesa", "Despesa", "bg-fill-danger"],
    ["receita", "Receita", "bg-brand"],
    ["transferencia", "Transferência", "bg-brand"],
  ])("%s marcada usa a própria cor, e só ela fica pintada", (value, rotulo, cor) => {
    render(<TipoLancamentoChips value={value} onChange={vi.fn()} />);
    for (const radio of screen.getAllByRole("radio")) {
      const pintada = /bg-(brand|fill-danger)/.exec(radio.className)?.[0] ?? null;
      expect(pintada).toBe(radio.textContent === rotulo ? cor : null);
    }
  });
});
