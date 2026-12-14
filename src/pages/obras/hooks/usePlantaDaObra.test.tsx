import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { usePlantaDaObra } from "./usePlantaDaObra";
import type { ProjetoArquivo } from "./useObraProjetoArquivos";

const download = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { storage: { from: () => ({ download }) } },
}));

const arquivo = (status: string) => ({ id: "a1", status }) as ProjetoArquivo;
const envolver = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
};

describe("usePlantaDaObra", () => {
  beforeEach(() => download.mockReset());

  it("não busca enquanto nenhum arquivo foi lido", () => {
    const { result } = renderHook(() => usePlantaDaObra("o1", "e1", [arquivo("na_fila")]), { wrapper: envolver() });
    expect(result.current.fetchStatus).toBe("idle");
    expect(download).not.toHaveBeenCalled();
  });

  it("baixa o planta.json da pasta da obra quando há leitura pronta", async () => {
    const planta = { obra: "o1", pavs: [] };
    download.mockResolvedValue({ data: new Blob([JSON.stringify(planta)]), error: null });
    const { result } = renderHook(() => usePlantaDaObra("o1", "e1", [arquivo("pronto")]), { wrapper: envolver() });
    await waitFor(() => expect(result.current.data).toEqual(planta));
    expect(download).toHaveBeenCalledWith("e1/o1/planta.json");
  });

  it("devolve null quando o arquivo ainda não existe", async () => {
    download.mockResolvedValue({ data: null, error: new Error("not found") });
    const { result } = renderHook(() => usePlantaDaObra("o1", "e1", [arquivo("revisar")]), { wrapper: envolver() });
    await waitFor(() => expect(result.current.data).toBeNull());
  });
});
