import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabaseFake } from "@/hooks/testing/supabaseFake";
import { useCargaDaEquipe } from "./useCargaDaEquipe";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/hooks/testing/supabaseFake")).supabaseFake.client,
}));

const ler = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useCargaDaEquipe(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    ),
  }).result;
};

beforeEach(() => supabaseFake.reset());

describe("useCargaDaEquipe", () => {
  it("soma disciplina aberta e tarefa; concluída não pesa", async () => {
    const disc = (status: string, projeto_id: string) => ({
      pessoa_id: "ana",
      disciplina: { projeto_id, data_fim: "2020-01-10", status },
    });
    supabaseFake.respond("projeto_disciplina_responsaveis", "select", {
      data: [disc("Em andamento", "p1"), disc("Concluído", "p2")],
    });
    supabaseFake.respond("tarefa_responsaveis", "select", {
      data: [{ pessoa_id: "ana", tarefa: { prazo: null, projeto_id: null, obra_id: "o1" } }],
    });
    const r = ler();
    await waitFor(() => expect(r.current.data?.get("ana")).toEqual({ projetos: 1, obras: 1, semana: 0, atrasadas: 1 }));
  });

  it("sem linhas, carga vazia; falha em qualquer leitura é erro", async () => {
    supabaseFake.respond("projeto_disciplina_responsaveis", "select", { data: null });
    supabaseFake.respond("tarefa_responsaveis", "select", { data: null });
    const vazio = ler();
    await waitFor(() => expect(vazio.current.data?.size).toBe(0));
    supabaseFake.respond("tarefa_responsaveis", "select", { error: { message: "x" } });
    const a = ler();
    await waitFor(() => expect(a.current.isError).toBe(true));
    supabaseFake.respond("projeto_disciplina_responsaveis", "select", { error: { message: "x" } });
    const b = ler();
    await waitFor(() => expect(b.current.isError).toBe(true));
  });
});
