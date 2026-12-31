import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as renderizar, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { McpOperacaoCard } from "./McpOperacaoCard";

const revisar = vi.hoisted(() => vi.fn());
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("./hooks/useMcpOperacoes", () => ({
  useMcpOperacoesRevisar: () => ({ mutateAsync: revisar, isPending: false }),
}));
vi.mock("sonner", () => ({ toast: toastMock }));
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));

const pedido = {
  id: "r1",
  operacao: "convidar_portal" as const,
  registro_id: "c1",
  titulo: "Lima",
  email: "dono@lima.test",
};

const render = (ui: ReactElement) =>
  renderizar(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {ui}
    </QueryClientProvider>
  );

beforeEach(() => vi.clearAllMocks());

describe("McpOperacaoCard", () => {
  it("shows who gets the invite and sends only after the second confirmation", async () => {
    revisar.mockResolvedValue(undefined);
    render(<McpOperacaoCard pedido={pedido} />);
    expect(screen.getByText("dono@lima.test")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Enviar convite" }));
    expect(revisar).not.toHaveBeenCalled();
    const [, confirmar] = screen.getAllByRole("button", { name: "Enviar convite", hidden: true });
    await userEvent.click(confirmar);
    expect(revisar).toHaveBeenCalledWith({ pedido, aprovar: true });
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith("Convite enviado"));
  });

  it("shows the amount and the date on a payment request", () => {
    render(
      <McpOperacaoCard
        pedido={{
          id: "r2",
          operacao: "marcar_recebido",
          registro_id: "rec1",
          titulo: "Parcela Lima",
          valor: 1500,
          data: "2026-12-21",
        }}
      />
    );
    expect(screen.getByText("Marcar como recebida: Parcela Lima")).toBeInTheDocument();
    expect(screen.getByText(/1\.500,00.*em 21\/12\/2026/)).toBeInTheDocument();
  });

  it("calculates the payroll on screen and only then allows closing it", async () => {
    rpc.mockResolvedValue({ data: [{ total_receber: 4000 }, { total_receber: 2000 }], error: null });
    render(
      <McpOperacaoCard
        pedido={{ id: "r3", operacao: "fechar_folha", registro_id: "", titulo: "12/2026", mes: 12, ano: 2026 }}
      />
    );
    expect(await screen.findByText(/2 pessoas · total.*6\.000,00/)).toBeInTheDocument();
    expect(rpc).toHaveBeenCalledWith("get_folha_preview", { p_mes: 12, p_ano: 2026 });
    expect(screen.getByRole("button", { name: "Fechar folha" })).toBeEnabled();
  });

  it("blocks closing when the payroll cannot be calculated", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "sem permissão" } });
    render(
      <McpOperacaoCard
        pedido={{ id: "r4", operacao: "fechar_folha", registro_id: "", titulo: "12/2026", mes: 12, ano: 2026 }}
      />
    );
    expect(await screen.findByText("Não foi possível calcular a folha")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fechar folha" })).toBeDisabled();
  });

  it("closes the dialog and says why when the server refuses", async () => {
    revisar.mockRejectedValue({ message: "O registro mudou depois do pedido" });
    render(<McpOperacaoCard pedido={pedido} />);
    await userEvent.click(screen.getByRole("button", { name: "Enviar convite" }));
    const [, confirmar] = screen.getAllByRole("button", { name: "Enviar convite", hidden: true });
    await userEvent.click(confirmar);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(toastMock.error).toHaveBeenCalledWith("Não foi possível concluir o pedido", {
      description: expect.stringMatching(/pode já ter sido baixado/),
    });
  });
});
