import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ exemplo: true, rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", async () => {
  const { createSupabaseFrom } = await import("@/test/supabaseChain");
  return {
    supabase: { from: createSupabaseFrom(() => ({ data: { exemplo: h.exemplo } })).from, rpc: h.rpc },
  };
});

import { AvisoProjetoDeExemplo } from "./AvisoProjetoDeExemplo";

const montar = (nome = "Projeto de exemplo", canEdit = true) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={["/projetos/p1"]}>
        <Routes>
          <Route path="/projetos/:id" element={<AvisoProjetoDeExemplo id="p1" nome={nome} canEdit={canEdit} />} />
          <Route path="/projetos" element={<p>lista</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );

describe("AvisoProjetoDeExemplo", () => {
  beforeEach(() => {
    h.exemplo = true;
    h.rpc.mockReset().mockResolvedValue({ error: null });
  });

  it("só exclui depois de confirmar, e volta para a lista", async () => {
    montar();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Excluir exemplo" }));
    expect(h.rpc).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Excluir" }));
    expect(await screen.findByText("lista")).toBeInTheDocument();
    expect(h.rpc).toHaveBeenCalledWith("rpc_excluir_projeto", { p_id: "p1" });
  });

  it("quem não edita vê o aviso, sem o botão", async () => {
    montar(undefined, false);
    expect(await screen.findByText("Este é um projeto de exemplo")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("projeto renomeado, ou de mesmo nome criado pela pessoa, não mostra nada", async () => {
    montar("Casa da Praia");
    h.exemplo = false;
    montar();
    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
  });
});
