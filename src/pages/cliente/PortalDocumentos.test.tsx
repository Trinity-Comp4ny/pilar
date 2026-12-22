import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { PortalDocumentos } from "./PortalDocumentos";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("@/hooks/useClienteAuth", () => ({ getPortalToken: () => "t1" }));

const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PortalDocumentos projetoId="p1" />
    </QueryClientProvider>
  );
beforeEach(() => rpc.mockReset());

describe("PortalDocumentos", () => {
  it("lista a versão liberada com o link do arquivo", async () => {
    rpc.mockResolvedValue({
      data: [
        {
          id: "1",
          codigo: "EST-05",
          titulo: "Pilares",
          disciplina: null,
          revisao: "R03",
          url: "https://drive.google.com/x",
          liberada_em: "2026-12-11T18:00:00Z",
        },
      ],
      error: null,
    });
    abrir();
    expect(await screen.findByRole("link", { name: /Pilares/ })).toHaveAttribute("href", "https://drive.google.com/x");
    expect(screen.getByText("EST-05 · R03, liberada em 11/12/2026")).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledWith("portal_listar_documentos", { p_token: "t1", p_projeto_id: "p1" });
  });

  it("sem documento, ou com erro, não ocupa a tela", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "x" } });
    const { container } = abrir();
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
