import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { sb } from "@/pages/financeiro/testing/supabaseMock";

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/pages/financeiro/testing/supabaseMock")).sb.client,
}));

import { useFunil } from "./useFunil";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);

beforeEach(() => sb.reset());

describe("useFunil", () => {
  it("o último dia entra inteiro e a soma passa dos primeiros mil", async () => {
    const mil = Array.from({ length: 1000 }, () => ({ status: "Novo" }));
    sb.resultado("leads_safe.select", [
      { data: mil, error: null },
      { data: [{ status: "Ganho" }], error: null },
    ]);
    const { result } = renderHook(() => useFunil(new Date(2026, 9, 1), new Date(2026, 9, 31)), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(1001));
    expect(sb.de("leads_safe", "gte")[0].args).toEqual(["created_at", new Date(2026, 9, 1).toISOString()]);
    expect(sb.de("leads_safe", "lt")[0].args).toEqual(["created_at", new Date(2026, 10, 1).toISOString()]);
  });

  it("sem período lê tudo, e a falha do banco aparece", async () => {
    sb.resultado("leads_safe.select", { data: null, error: { message: "boom" } });
    const { result } = renderHook(() => useFunil(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(sb.de("leads_safe", "gte")).toHaveLength(0);
  });
});
