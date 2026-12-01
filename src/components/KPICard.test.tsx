import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DollarSign } from "lucide-react";
import { KPICard } from "./KPICard";

// Smoke test de render (spec #45): o card de indicador é a peça mais reusada das
// telas de dinheiro. Aqui só se garante que ele renderiza com props mínimas, formata
// número como moeda e respeita o estado de loading, sem mock de dados.
describe("KPICard", () => {
  it("renderiza label e formata value numérico como moeda", () => {
    render(<KPICard label="Saldo" value={1234.5} icon={DollarSign} />);
    expect(screen.getByText("Saldo")).toBeInTheDocument();
    expect(screen.getByText(/R\$/)).toBeInTheDocument();
  });

  it("exibe value string sem formatar", () => {
    render(<KPICard label="Projetos" value="12 ativos" />);
    expect(screen.getByText("12 ativos")).toBeInTheDocument();
  });

  it("em loading não mostra o valor nem o subtitle", () => {
    render(<KPICard label="A receber" value={999} subtitle="não deveria aparecer" loading />);
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();
    expect(screen.queryByText("não deveria aparecer")).not.toBeInTheDocument();
  });

  it("com onClick vira botão acessível e dispara ao clicar", async () => {
    const onClick = vi.fn();
    render(<KPICard label="Vencido" value={0} onClick={onClick} />);
    const card = screen.getByRole("button");
    await userEvent.click(card);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("não aciona indicador enquanto carrega", async () => {
    const onClick = vi.fn();
    render(<KPICard label="Vencido" value={0} onClick={onClick} loading />);
    await userEvent.click(screen.getByText("Vencido"));
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("não transforma campo editável do indicador em botão aninhado", async () => {
    const onClick = vi.fn();
    render(<KPICard label="Meta" value={0} onClick={onClick} valueSlot={<input aria-label="Valor da meta" />} />);
    await userEvent.click(screen.getByRole("textbox", { name: "Valor da meta" }));
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("valor que não cabe corta com reticências e mantém o valor completo no title", () => {
    render(<KPICard label="A receber" value={1234567.89} icon={DollarSign} />);
    const valor = screen.getByText(/R\$/);
    // O texto visível pode ser cortado pelo CSS (truncate); o title guarda o valor inteiro.
    expect(valor).toHaveClass("truncate");
    expect(valor).toHaveAttribute("title", valor.textContent ?? "");
  });
});
