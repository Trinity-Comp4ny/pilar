import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({ rpc: vi.fn(), assinar: vi.fn(), contas: [{ id: "c1", nome: "Itaú PJ" }] }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: h.rpc, storage: { from: () => ({ createSignedUrl: h.assinar }) } },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/hooks/useContasOpcoes", () => ({ useContasOpcoes: () => h.contas }));

import { toast } from "sonner";
import { PagamentoInformadoCard } from "./PagamentoInformadoCard";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const INFORME = {
  id: "i1",
  receita_id: "r1",
  informado_por_nome: "Marina Prado",
  data_pagamento: "2026-11-08",
  observacao: "Pago pelo sócio",
  comprovante_path: "e1/r1/x.pdf",
  comprovante_nome: "comprovante.pdf",
  created_at: "2026-11-08T12:00:00Z",
  receitas: { descricao: "Entrada", valor: 1500, projetos: { nome: "Residência Seed" } },
};
const onDecidido = vi.fn();

function abrir(props: { temConta?: boolean; canEdit?: boolean; onOutroValor?: () => void } = {}) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PagamentoInformadoCard informe={INFORME} temConta canEdit onDecidido={onDecidido} {...props} />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  h.rpc.mockResolvedValue({ data: null, error: null });
  h.assinar.mockResolvedValue({ data: { signedUrl: "https://seed.test/x.pdf" }, error: null });
});

describe("PagamentoInformadoCard", () => {
  it("mostra quem informou, a observação e o link do comprovante", async () => {
    abrir();
    expect(screen.getByText(/Marina Prado · pago em 08\/11\/2026/)).toBeInTheDocument();
    expect(screen.getByText("Pago pelo sócio")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Ver comprovante" })).toHaveAttribute("href", "https://seed.test/x.pdf")
    );
  });

  it("confirma com a data que o cliente informou", async () => {
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "Confirmar recebimento" }));
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar recebimento" }));
    await waitFor(() => expect(onDecidido).toHaveBeenCalled());
    expect(h.rpc).toHaveBeenCalledWith("rpc_decidir_pagamento_informado", {
      p_id: "i1",
      p_confirmar: true,
      p_data: "2026-11-08",
      p_conta: undefined,
    });
  });

  it("parcela sem conta só confirma depois de escolher uma", async () => {
    abrir({ temConta: false });
    await userEvent.click(screen.getByRole("button", { name: "Confirmar recebimento" }));
    expect(await screen.findByRole("combobox", { name: "Conta" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar recebimento" })).toBeDisabled();
  });

  it("recusa exige motivo e manda o texto ao cliente", async () => {
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "Recusar" }));
    const enviar = await screen.findByRole("button", { name: "Recusar comprovante" });
    expect(enviar).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Motivo"), "Valor menor");
    await userEvent.click(enviar);
    await waitFor(() => expect(onDecidido).toHaveBeenCalled());
    expect(h.rpc).toHaveBeenCalledWith("rpc_decidir_pagamento_informado", {
      p_id: "i1",
      p_confirmar: false,
      p_motivo: "Valor menor",
    });
  });

  it("erro da regra aparece e nada é dado como feito", async () => {
    h.rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "Este pagamento já foi conferido" } });
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "Confirmar recebimento" }));
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar recebimento" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Este pagamento já foi conferido"));
    expect(onDecidido).not.toHaveBeenCalled();
  });

  it("quem só visualiza vê o comprovante, sem decidir", () => {
    abrir({ canEdit: false });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("entrou outro valor: só aparece quando dá para registrar", async () => {
    const onOutroValor = vi.fn();
    abrir();
    expect(screen.queryByRole("button", { name: "Entrou outro valor" })).not.toBeInTheDocument();
    abrir({ onOutroValor });
    await userEvent.click(screen.getByRole("button", { name: "Entrou outro valor" }));
    expect(onOutroValor).toHaveBeenCalled();
  });
});
