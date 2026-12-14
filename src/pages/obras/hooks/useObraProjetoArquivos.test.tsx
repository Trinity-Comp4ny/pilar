import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  useEnviarArquivo,
  useObraProjetoArquivos,
  useObraProjetoEtapas,
  useRemoverArquivo,
  type ProjetoArquivo,
} from "./useObraProjetoArquivos";

const db = vi.hoisted(() => ({
  upload: vi.fn(),
  remove: vi.fn(),
  insert: vi.fn(),
  del: vi.fn(),
  lista: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    storage: { from: () => ({ upload: db.upload, remove: db.remove }) },
    from: () => ({
      select: () => ({ eq: () => ({ order: db.lista }) }),
      insert: db.insert,
      delete: () => ({ eq: db.del }),
    }),
  },
}));

const montar = <T,>(hook: () => T) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(hook, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    ),
  });
};
const arquivo = new File(["AC1032"], "térreo.dwg");
const linha = { id: "a1", caminho: "e1/o1/x.dwg" } as ProjetoArquivo;

describe("useObraProjetoArquivos", () => {
  beforeEach(() => {
    for (const f of [db.upload, db.remove, db.insert, db.del]) f.mockReset().mockResolvedValue({ error: null });
    db.lista.mockReset().mockResolvedValue({ data: [linha], error: null });
  });

  it("lista os arquivos da obra e propaga o erro", async () => {
    const ok = montar(() => useObraProjetoArquivos("o1"));
    await waitFor(() => expect(ok.result.current.data).toEqual([linha]));
    db.lista.mockResolvedValue({ data: null, error: new Error("x") });
    const falha = montar(() => useObraProjetoArquivos("o1"));
    await waitFor(() => expect(falha.result.current.isError).toBe(true));
  });

  it("lê as etapas só quando pedido", async () => {
    const { result } = montar(() => useObraProjetoEtapas("o1", true));
    await waitFor(() => expect(result.current.data).toEqual([linha]));
    db.lista.mockResolvedValue({ data: null, error: new Error("x") });
    const falha = montar(() => useObraProjetoEtapas("o1", true));
    await waitFor(() => expect(falha.result.current.isError).toBe(true));
  });

  it("envia para a pasta da empresa e da obra", async () => {
    const { result } = montar(() => useEnviarArquivo("o1", "e1"));
    await act(() => result.current.mutateAsync({ arquivo, disciplina: "arquitetura" }));
    expect(db.upload.mock.calls[0][0]).toMatch(/^e1\/o1\/.+\.dwg$/);
    expect(db.insert).toHaveBeenCalledWith(expect.objectContaining({ nome: "térreo.dwg", formato: "dwg" }));
  });

  it("apaga o objeto quando a linha não grava, e não grava quando o envio falha", async () => {
    const { result } = montar(() => useEnviarArquivo("o1", "e1"));
    db.insert.mockResolvedValue({ error: new Error("rls") });
    await act(() => expect(result.current.mutateAsync({ arquivo, disciplina: "arquitetura" })).rejects.toThrow("rls"));
    expect(db.remove).toHaveBeenCalledTimes(1);
    db.insert.mockClear();
    db.upload.mockResolvedValue({ error: new Error("rede") });
    await act(() => expect(result.current.mutateAsync({ arquivo, disciplina: "arquitetura" })).rejects.toThrow("rede"));
    expect(db.insert).not.toHaveBeenCalled();
    await act(() =>
      expect(result.current.mutateAsync({ arquivo: new File(["x"], "a.pdf"), disciplina: "outros" })).rejects.toThrow(
        "Só DWG"
      )
    );
  });

  it("remove o objeto antes da linha", async () => {
    const { result } = montar(() => useRemoverArquivo("o1"));
    await act(() => result.current.mutateAsync(linha));
    expect(db.del).toHaveBeenCalledWith("id", "a1");
    db.del.mockResolvedValue({ error: new Error("linha") });
    await act(() => expect(result.current.mutateAsync(linha)).rejects.toThrow("linha"));
    db.remove.mockResolvedValue({ error: new Error("objeto") });
    await act(() => expect(result.current.mutateAsync(linha)).rejects.toThrow("objeto"));
  });
});
