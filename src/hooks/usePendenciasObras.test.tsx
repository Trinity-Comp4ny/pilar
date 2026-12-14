import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, renderHook, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ContadorPendencias } from "@/components/ContadorPendencias";
import { usePendenciasObras } from "./usePendenciasObras";

const db = vi.hoisted(() => ({ in: vi.fn() }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: () => true }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ select: () => ({ in: db.in }) }) },
}));

const montar = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => usePendenciasObras(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    ),
  });
};

describe("pendências das obras", () => {
  it("conta por obra e propaga o erro", async () => {
    db.in.mockResolvedValue({ data: [{ obra_id: "a" }, { obra_id: "a" }, { obra_id: "b" }], error: null });
    const ok = montar();
    await waitFor(() => expect(ok.result.current.data?.total).toBe(3));
    expect(ok.result.current.data?.porObra.get("a")).toBe(2);
    db.in.mockResolvedValue({ data: null, error: new Error("x") });
    const falha = montar();
    await waitFor(() => expect(falha.result.current.isError).toBe(true));
  });

  it("não mostra zero e resume acima de 99", () => {
    const { container, rerender } = render(<ContadorPendencias total={0} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<ContadorPendencias total={120} />);
    expect(screen.getByText("99+")).toBeInTheDocument();
  });
});
