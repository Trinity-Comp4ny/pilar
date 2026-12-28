import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  resposta: { data: [] as unknown[] | null, error: null as Error | null },
  eq: vi.fn(),
  csv: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => {
  const q: Record<string, unknown> = { range: async () => h.resposta };
  for (const m of ["select", "is", "order"]) q[m] = () => q;
  q.eq = (...a: unknown[]) => (h.eq(...a), q);
  return { supabase: { from: () => q } };
});
vi.mock("@/lib/planilha", async (orig) => ({
  ...(await orig<typeof import("@/lib/planilha")>()),
  baixarCsv: h.csv,
}));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));

import RelatorioPrazos from "./RelatorioPrazos";

const linha = (nome: string, extra = {}) => ({
  id: nome,
  nome,
  data_inicio: "2026-03-01",
  data_fim: "2026-03-20",
  data_fim_base: "2026-03-10",
  data_fim_real: "2026-03-15",
  revisoes_incluidas: 1,
  projetos: { id: "p1", nome: "Casa Alta" },
  projeto_disciplina_responsaveis: [{ pessoas: { nome: "Ana" } }, { pessoas: null }],
  projeto_disciplina_revisoes: [
    { solicitada_em: "2026-03-08", causa: "cliente", created_at: "2" },
    { solicitada_em: "2026-03-08", causa: "interno", created_at: "1" },
  ],
  ...extra,
});

const montar = (de?: Date, ate?: Date) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<RelatorioPrazos de={de} ate={ate} />} />
          <Route path="/projetos/:id" element={<p>pagina do projeto</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );

beforeEach(() => {
  vi.clearAllMocks();
  h.resposta = {
    data: [linha("Estrutural"), linha("Elétrico", { data_fim_base: null, revisoes_incluidas: null })],
    error: null,
  };
});

describe("RelatorioPrazos", () => {
  it("compara com a data combinada e, sem ela, com a prevista", async () => {
    montar();
    expect(await screen.findByText("1 de 2")).toBeInTheDocument();
    // Atrasada só a Estrutural: combinada dia 10, concluída dia 15.
    expect(screen.getAllByText("5 dias").length).toBeGreaterThan(0);
    // A segunda revisão (pela ordem de registro) é a do cliente.
    expect(screen.getByText("1 a pedido do cliente")).toBeInTheDocument();
    expect(screen.getByText(/1 disciplina com revisão não tem o limite/)).toBeInTheDocument();
    expect(h.eq).toHaveBeenCalledWith("projetos.exemplo", false);
  });

  it("agrupa por responsável e por projeto, e o projeto abre", async () => {
    montar();
    fireEvent.click(await screen.findByText("Responsável"));
    expect(screen.getByText("Ana")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Projeto"));
    fireEvent.click(screen.getByText("Casa Alta"));
    expect(screen.getByText("pagina do projeto")).toBeInTheDocument();
  });

  it("exporta o que está na tela", async () => {
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Exportar CSV" }));
    expect(h.csv).toHaveBeenCalledWith(
      "prazos-e-revisoes-por-disciplina.csv",
      expect.stringContaining("Estrutural;1;0;5,0")
    );
  });

  it("fora do período fica vazio", async () => {
    montar(new Date(2026, 5, 1), new Date(2026, 5, 30));
    expect(await screen.findByText("Nada concluído neste período")).toBeInTheDocument();
  });

  it("falha de leitura aparece, sem virar relatório vazio", async () => {
    h.resposta = { data: null, error: new Error("x") };
    montar();
    expect(
      await screen.findByRole("button", { name: /tentar|recarregar/i }).catch(() => screen.getByRole("alert"))
    ).toBeInTheDocument();
    expect(screen.queryByText("Nada concluído neste período")).not.toBeInTheDocument();
  });
});
