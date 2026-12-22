import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { aceiteDoPortal } from "@/components/AditivoProjetoDialogs";
import type { EscopoRow } from "@/hooks/useEscopos";
import { AditivoReviewCard } from "./AditivoReviewCard";

const { rpc, toast } = vi.hoisted(() => ({ rpc: vi.fn(), toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("sonner", () => ({ toast }));

const base = {
  id: "a1",
  projeto_id: "p1",
  descricao: "Nova fachada",
  justificativa: "Pedido do cliente",
  status: "pendente_aprovacao",
  created_by: "u1",
  created_at: "2027-01-02T12:00:00Z",
  pode_ver_valor: true,
  valor_aditivo: 1500,
  impacto_prazo_dias: null,
  responder_ate: null,
  enviado_cliente_em: null,
  descricao_cliente: null,
  motivo_cliente: null,
  resposta_cliente: null,
  resposta_cliente_em: null,
  resposta_cliente_nome: null,
  resposta_cliente_comentario: null,
  escopo_itens: [],
} as unknown as EscopoRow;

const enviado = {
  ...base,
  enviado_cliente_em: "2027-01-02T12:00:00Z",
  responder_ate: "2027-01-10",
  impacto_prazo_dias: 10,
} as EscopoRow;

function montar(escopo: EscopoRow) {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <AditivoReviewCard escopo={escopo} canEdit onAprovar={vi.fn()} onRejeitar={vi.fn()} />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: null, error: null });
});
afterEach(cleanup);

describe("aditivo no escritório", () => {
  it("envia ao cliente com o texto, os dias e a data para responder", async () => {
    montar(base);
    fireEvent.click(screen.getByRole("button", { name: "Enviar ao cliente" }));
    expect(screen.getByLabelText("Por que muda")).toHaveProperty("value", "Pedido do cliente");
    fireEvent.change(screen.getByLabelText("Dias a mais no prazo"), { target: { value: "10" } });
    fireEvent.submit(screen.getByRole("dialog").querySelector("form")!);

    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(rpc).toHaveBeenCalledWith(
      "rpc_enviar_aditivo_cliente",
      expect.objectContaining({ p_aditivo: "a1", p_impacto_prazo_dias: 10, p_motivo: "Pedido do cliente" })
    );
  });

  it("não pré-preenche a nota interna do agente e mostra o erro do banco", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "Vincule um cliente ao projeto" } });
    montar({ ...base, created_by: null } as EscopoRow);
    fireEvent.click(screen.getByRole("button", { name: "Enviar ao cliente" }));
    const motivo = screen.getByLabelText("Por que muda");
    expect(motivo).toHaveProperty("value", "");
    fireEvent.change(motivo, { target: { value: "Mudança pedida na reunião" } });
    fireEvent.change(screen.getByLabelText("Dias a mais no prazo"), { target: { value: "0" } });
    fireEvent.submit(screen.getByRole("dialog").querySelector("form")!);

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Vincule um cliente ao projeto"));
  });

  it("mostra que aguarda resposta e permite enviar de novo", () => {
    montar(enviado);
    expect(screen.getByText("Aguardando resposta do cliente")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Enviar de novo" })).toBeTruthy();
  });

  it("mostra quem aceitou e leva o aceite para a aprovação", () => {
    const aceito = {
      ...enviado,
      resposta_cliente: "aceito",
      resposta_cliente_nome: "Maria Dona",
      resposta_cliente_em: "2027-01-03T12:00:00Z",
      resposta_cliente_comentario: "De acordo",
    } as EscopoRow;
    montar(aceito);
    expect(screen.getByText("Aceito por Maria Dona")).toBeTruthy();
    expect(screen.getByText("De acordo")).toBeTruthy();
    expect(aceiteDoPortal(aceito)).toContain("Aceito no portal por Maria Dona");
    expect(aceiteDoPortal(enviado)).toBe("");
  });

  it("mostra a recusa e não oferece envio sem valor", () => {
    montar({
      ...enviado,
      valor_aditivo: 0,
      resposta_cliente: "recusado",
      resposta_cliente_nome: "Maria Dona",
    } as EscopoRow);
    expect(screen.getByText("Recusado por Maria Dona")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Enviar/ })).toBeNull();
  });

  it("marcos: enviar não é aceite, aprovado sem aceite não finge aceite e rejeitado não mostra", () => {
    const feitos = () => screen.getAllByText("concluído").length;
    montar(base);
    expect(feitos()).toBe(1);
    cleanup();
    montar(enviado);
    expect(feitos()).toBe(2);
    cleanup();
    montar({ ...base, status: "aprovado" } as EscopoRow);
    expect(feitos()).toBe(2);
    expect(screen.getByText("Aceite do cliente")).toHaveTextContent("falta");
    cleanup();
    montar({ ...base, status: "rejeitado" } as EscopoRow);
    expect(screen.queryByRole("list", { name: "Andamento do aditivo" })).not.toBeInTheDocument();
  });
});
