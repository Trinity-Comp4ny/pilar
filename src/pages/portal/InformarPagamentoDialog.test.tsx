import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { format } from "date-fns";
import { FunctionsHttpError } from "@supabase/supabase-js";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/monitoring", () => ({ reportInvokeError: vi.fn() }));
vi.mock("@/hooks/useClienteAuth", () => ({ getPortalToken: () => "tok" }));

import { toast } from "sonner";
import { InformarPagamentoDialog } from "./InformarPagamentoDialog";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const PARCELA = {
  id: "r1",
  projeto_id: "p1",
  projeto_nome: "Residência Seed",
  descricao: "Entrada",
  valor: 1500,
  data_vencimento: "2026-11-01",
  data_recebimento: null,
  status: "Pendente",
  informe: null,
};
const pdf = () => new File(["%PDF-1.4"], "comprovante.pdf", { type: "application/pdf" });
const onClose = vi.fn();

function abrir() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <InformarPagamentoDialog parcela={PARCELA} onClose={onClose} />
    </QueryClientProvider>
  );
  return document.querySelector<HTMLInputElement>('input[type="file"]')!;
}

beforeEach(() => vi.clearAllMocks());

describe("InformarPagamentoDialog", () => {
  it("só envia com comprovante; manda parcela, data de hoje, observação e arquivo", async () => {
    invoke.mockResolvedValue({ data: { success: true }, error: null });
    const input = abrir();
    const enviar = screen.getByRole("button", { name: "Enviar comprovante" });
    expect(enviar).toBeDisabled();
    await userEvent.upload(input, pdf());
    expect(screen.getByText("comprovante.pdf")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Observação (opcional)"), "Pago pelo sócio");
    await userEvent.click(enviar);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const [nome, { body }] = invoke.mock.calls[0] as [string, { body: FormData }];
    expect(nome).toBe("portal-informar-pagamento");
    expect(body.get("session_token")).toBe("tok");
    expect(body.get("receita_id")).toBe("r1");
    expect(body.get("data_pagamento")).toBe(format(new Date(), "yyyy-MM-dd"));
    expect(body.get("observacao")).toBe("Pago pelo sócio");
    expect((body.get("file") as File).name).toBe("comprovante.pdf");
  });

  it("recusa tipo e tamanho fora do limite antes de enviar", async () => {
    const input = abrir();
    const user = userEvent.setup({ applyAccept: false });
    await user.upload(input, new File(["x"], "nota.txt", { type: "text/plain" }));
    expect(screen.getByRole("alert")).toHaveTextContent("PDF ou imagem");
    const grande = pdf();
    Object.defineProperty(grande, "size", { value: 11 * 1024 * 1024 });
    await user.upload(input, grande);
    expect(screen.getByRole("alert")).toHaveTextContent("até 10 MB");
    expect(screen.getByRole("button", { name: "Enviar comprovante" })).toBeDisabled();
  });

  it("erro do servidor mostra a mensagem dele e mantém o formulário aberto", async () => {
    const corpo = { success: false, error: "Esta parcela não está em aberto" };
    invoke.mockResolvedValue({
      data: null,
      error: new FunctionsHttpError(new Response(JSON.stringify(corpo), { status: 409 })),
    });
    await userEvent.upload(abrir(), pdf());
    await userEvent.click(screen.getByRole("button", { name: "Enviar comprovante" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(expect.any(String), { description: "Esta parcela não está em aberto" })
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText("comprovante.pdf")).toBeInTheDocument();
  });
});
