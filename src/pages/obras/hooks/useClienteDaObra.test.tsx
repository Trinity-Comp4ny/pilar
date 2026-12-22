import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useClienteDaObra } from "./useClienteDaObra";

const { respostas } = vi.hoisted(() => ({ respostas: { projetos: vi.fn(), clientes: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (tabela: "projetos" | "clientes") => ({
      select: () => ({ eq: (_c: string, id: string) => ({ maybeSingle: () => respostas[tabela](id) }) }),
    }),
  },
}));

const ler = (clienteId: string | null, projetoId: string | null) =>
  renderHook(() => useClienteDaObra(clienteId, projetoId), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        {children}
      </QueryClientProvider>
    ),
  });

beforeEach(() => {
  vi.resetAllMocks();
  respostas.clientes.mockResolvedValue({
    data: { id: "c1", nome: "Helena", sobrenome: "Prado", email: "h@seed.test", empresa_id: "e1" },
    error: null,
  });
});

describe("useClienteDaObra", () => {
  it("usa o cliente do cadastro da obra, sem consultar o projeto", async () => {
    const { result } = ler("c1", "p1");
    await waitFor(() =>
      expect(result.current.data).toEqual({ id: "c1", nome: "Helena Prado", email: "h@seed.test", empresaId: "e1" })
    );
    expect(respostas.projetos).not.toHaveBeenCalled();
  });

  it("sem cliente na obra, usa o do projeto", async () => {
    respostas.projetos.mockResolvedValue({ data: { cliente_id: "c9" }, error: null });
    const { result } = ler(null, "p1");
    await waitFor(() => expect(result.current.data?.id).toBe("c1"));
    expect(respostas.clientes).toHaveBeenCalledWith("c9");
  });

  it("sem cliente em lugar nenhum devolve null; sem projeto nem busca", async () => {
    respostas.projetos.mockResolvedValue({ data: { cliente_id: null }, error: null });
    const { result } = ler(null, "p1");
    await waitFor(() => expect(result.current.data).toBeNull());
    expect(respostas.clientes).not.toHaveBeenCalled();
    respostas.projetos.mockClear();
    ler(null, null);
    expect(respostas.projetos).not.toHaveBeenCalled();
  });

  it("cliente apagado devolve null; falha vira erro nas duas consultas", async () => {
    respostas.clientes.mockResolvedValueOnce({ data: null, error: null });
    const sumiu = ler("c1", null);
    await waitFor(() => expect(sumiu.result.current.data).toBeNull());
    respostas.clientes.mockResolvedValueOnce({ data: null, error: new Error("x") });
    const falhou = ler("c1", null);
    await waitFor(() => expect(falhou.result.current.isError).toBe(true));
    respostas.projetos.mockResolvedValueOnce({ data: null, error: new Error("x") });
    const projeto = ler(null, "p1");
    await waitFor(() => expect(projeto.result.current.isError).toBe(true));
  });
});
