import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({ maybeSingle: vi.fn(), upsert: vi.fn(), eq: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ select: () => ({ eq: h.eq }), upsert: h.upsert }) },
}));
vi.mock("@/lib/pdfFolha", () => ({ abrirPdf: vi.fn(), desenharFolha: vi.fn() }));

import { useProjetoLido, useSalvarProjetoLido } from "./useProjetoLido";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);
const sala = { nome: "Sala", area: 20, arquivo: null, folha: null };

beforeEach(() => {
  vi.clearAllMocks();
  h.eq.mockReturnValue({ maybeSingle: h.maybeSingle });
});

it("traz os ambientes gravados; proposta sem leitura fica vazia", async () => {
  h.maybeSingle.mockResolvedValueOnce({ data: { ambientes: [sala] }, error: null });
  const um = renderHook(() => useProjetoLido("p1"), { wrapper });
  await waitFor(() => expect(um.result.current.data).toEqual([sala]));
  h.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
  const outro = renderHook(() => useProjetoLido("p2"), { wrapper });
  await waitFor(() => expect(outro.result.current.data).toEqual([]));
});

it("proposta nova não consulta, e erro do banco aparece como erro", async () => {
  renderHook(() => useProjetoLido(null), { wrapper });
  expect(h.eq).not.toHaveBeenCalled();
  h.maybeSingle.mockResolvedValue({ data: null, error: new Error("rede") });
  const { result } = renderHook(() => useProjetoLido("p1"), { wrapper });
  await waitFor(() => expect(result.current.isError).toBe(true));
});

it("grava uma lista por proposta, sem mandar empresa nem autor", async () => {
  h.upsert.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: new Error("rede") });
  const { result } = renderHook(() => useSalvarProjetoLido(), { wrapper });
  await result.current.mutateAsync({ propostaId: "p1", ambientes: [sala] });
  expect(h.upsert).toHaveBeenCalledWith({ proposta_id: "p1", ambientes: [sala] });
  await expect(result.current.mutateAsync({ propostaId: "p1", ambientes: [sala] })).rejects.toThrow("rede");
});
