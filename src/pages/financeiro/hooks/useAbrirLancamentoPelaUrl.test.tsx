import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { MemoryRouter, useSearchParams } from "react-router-dom";
import type { ReactNode } from "react";
import { sb } from "@/pages/financeiro/testing/supabaseMock";

const h = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/pages/financeiro/testing/supabaseMock")).sb.client,
}));
vi.mock("sonner", () => ({ toast: { error: h.toastError } }));

import { linkDoLancamento } from "@/lib/linkLancamento";
import { useAbrirLancamentoPelaUrl } from "./useAbrirLancamentoPelaUrl";

function montar(url: string, abrir: (l: unknown) => void) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
  );
  return renderHook(
    () => {
      useAbrirLancamentoPelaUrl(abrir);
      return useSearchParams()[0].toString();
    },
    { wrapper }
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  sb.reset();
});

describe("useAbrirLancamentoPelaUrl", () => {
  it("monta o link direto", () => {
    expect(linkDoLancamento("abc")).toBe("/gestao/financeiro?tab=lancamentos&lancamento=abc");
  });

  it("abre o lançamento do id e limpa o param, mantendo os demais", async () => {
    sb.resultado("lancamentos.select", { data: { id: "l1" }, error: null });
    const abrir = vi.fn();
    const { result } = montar("/x?tab=lancamentos&lancamento=l1", abrir);
    await waitFor(() => expect(abrir).toHaveBeenCalledWith({ id: "l1" }));
    await waitFor(() => expect(result.current).toBe("tab=lancamentos"));
  });

  it("avisa quando o lançamento não existe", async () => {
    sb.resultado("lancamentos.select", { data: null, error: null });
    const abrir = vi.fn();
    montar("/x?lancamento=zzz", abrir);
    await waitFor(() => expect(h.toastError).toHaveBeenCalled());
    expect(abrir).not.toHaveBeenCalled();
  });
});
