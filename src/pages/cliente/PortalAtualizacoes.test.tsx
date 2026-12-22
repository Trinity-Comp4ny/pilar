import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PortalAtualizacoes } from "./PortalAtualizacoes";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("@/hooks/useClienteAuth", () => ({ getPortalToken: () => "t1" }));

const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PortalAtualizacoes projetoId="p1" />
    </QueryClientProvider>
  );
beforeEach(() => rpc.mockReset());

describe("PortalAtualizacoes", () => {
  it("abre a mais recente e guarda as anteriores a um toque", async () => {
    rpc.mockResolvedValue({
      data: [
        { id: "2", texto: "Nova", publicada_em: "2026-12-18T19:00:00Z" },
        { id: "1", texto: "Velha", publicada_em: "2026-12-11T19:00:00Z" },
      ],
      error: null,
    });
    abrir();
    expect(await screen.findByText("Nova")).toBeInTheDocument();
    expect(screen.getByText("Atualização de 18/12/2026")).toBeInTheDocument();
    expect(screen.queryByText("Velha")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver anteriores" }));
    expect(screen.getByText("Velha")).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledWith("portal_listar_atualizacoes", { p_token: "t1", p_projeto_id: "p1" });
  });

  it("sem publicação, ou com erro, não ocupa a tela", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "x" } });
    const { container } = abrir();
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
