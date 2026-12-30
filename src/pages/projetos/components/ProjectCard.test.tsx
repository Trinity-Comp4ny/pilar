import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import type { Projeto } from "@/types/projetos";
import { ProjectCard } from "./ProjectCard";

vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: () => true }) }));
vi.mock("@/hooks/useMoneyMask", () => ({ useMoneyMask: () => (v: number) => `R$ ${v}` }));

const projeto = (dados: Record<string, unknown>) =>
  ({
    id: "p-1",
    nome: "Residência Silva",
    status: "Em andamento",
    valor_contrato: 1000,
    disciplinas: [],
    ...dados,
  }) as unknown as Projeto;

const montar = (dados: Record<string, unknown>, margem: number | null = null) =>
  render(<ProjectCard projeto={projeto(dados)} onClick={() => {}} margemBrutaPct={margem} />, {
    wrapper: MemoryRouter,
  });

describe("ProjectCard: selo de prazo", () => {
  it.each([
    ["Pausado", { status: "Paralisado", data_previsao: "2026-01-10" }],
    ["No prazo", { status: "Concluído", data_previsao: "2026-01-10", data_final: "2026-01-08" }],
    ["Com atraso", { status: "Concluído", data_previsao: "2026-01-10", data_final: "2026-01-12" }],
  ])("diz %s em vez de 0d", (texto, dados) => {
    montar(dados);
    expect(screen.getByText(texto)).toBeInTheDocument();
    expect(screen.queryByText("0d")).not.toBeInTheDocument();
  });

  it("não mostra a margem no card", () => {
    montar({}, 42);
    expect(screen.queryByText(/Margem/)).not.toBeInTheDocument();
  });
});
