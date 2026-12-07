import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { planoDoProjeto } from "../lib/planoDoFluxo";

const estado = vi.hoisted(() => ({ aviso: null as unknown, mutate: vi.fn() }));
vi.mock("@/pages/projetos/hooks/useAvisoDoFluxo", () => ({
  useAvisoDoFluxo: () => ({ data: estado.aviso }),
  useResolverAvisoDoFluxo: () => ({ mutate: estado.mutate, isPending: false }),
}));

import { AvisoFluxoAlterado } from "./AvisoFluxoAlterado";

const disc = (id: string, nome: string, ordem_etapa: number, extra = {}) => ({
  id,
  nome,
  ordem_etapa,
  status: "Não Iniciado",
  etapa_manual: false,
  ...extra,
});

const plano = planoDoProjeto(
  [
    { ordem: 1, nome: "Arquitetura" },
    { ordem: 2, nome: "Elétrica" },
    { ordem: 2, nome: "Estrutural" },
    { ordem: 3, nome: "CFTV" },
  ],
  { data_inicio: "2026-01-05", status: "Em Andamento" },
  [disc("a", "Arquitetura", 1), disc("b", "Elétrica", 3), disc("c", "Estrutural", 1, { etapa_manual: true })]
);

describe("AvisoFluxoAlterado", () => {
  beforeEach(() => {
    estado.mutate.mockReset();
    estado.aviso = { ...plano, fluxoId: "f1", nomeFluxo: "Galpão" };
  });

  it("resume a diferença e lista o que muda e o que fica", () => {
    render(<AvisoFluxoAlterado projetoId="p1" canEdit />);
    expect(screen.getByText(/1 disciplina nova · 1 muda de etapa/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver mudanças" }));
    expect(screen.getByText("Vai de etapa 3 para etapa 2")).toBeInTheDocument();
    expect(screen.getByText("Fica onde está (etapa 1)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Atualizar projeto" }));
    expect(estado.mutate).toHaveBeenCalledWith(expect.objectContaining({ aplicar: true }), expect.anything());
  });

  it("manter como está não aplica o plano", () => {
    render(<AvisoFluxoAlterado projetoId="p1" canEdit />);
    fireEvent.click(screen.getByRole("button", { name: "Manter como está" }));
    expect(estado.mutate).toHaveBeenCalledWith(expect.objectContaining({ aplicar: false }), expect.anything());
  });

  it("não aparece para quem não edita nem sem diferença", () => {
    const { container, rerender } = render(<AvisoFluxoAlterado projetoId="p1" canEdit={false} />);
    expect(container).toBeEmptyDOMElement();
    estado.aviso = null;
    rerender(<AvisoFluxoAlterado projetoId="p1" canEdit />);
    expect(container).toBeEmptyDOMElement();
  });
});
