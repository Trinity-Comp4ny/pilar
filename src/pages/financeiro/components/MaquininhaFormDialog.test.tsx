import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { sb } from "../testing/supabaseMock";
import type { Maquininha } from "@/lib/maquininha";
import type { ContaItem } from "../hooks/useContasCartoes";

// Cadastro da maquininha (SPEC 212).

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("../testing/supabaseMock")).sb.client,
}));
vi.mock("@/components/ui/select", async () => await import("../testing/nativeSelect"));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { toast } from "sonner";
import { MaquininhaFormDialog } from "./MaquininhaFormDialog";

const contas = [
  { id: "c1", nome: "Itaú PJ" },
  { id: "c2", nome: "Nubank" },
] as ContaItem[];
const salva: Maquininha = {
  id: "m1",
  nome: "Do escritório",
  conta_id: "c2",
  taxa_debito: 1.5,
  dias_debito: 1,
  taxas_credito: { "1": 3.5 },
  dias_credito: 30,
  recebimento: "de_uma_vez",
};

function setup(maquininha: Maquininha | null = null, lista = contas) {
  const onOpenChange = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MaquininhaFormDialog open onOpenChange={onOpenChange} maquininha={maquininha} contas={lista} />
    </QueryClientProvider>
  );
  return onOpenChange;
}
const gravado = (op: string) =>
  sb.chamadas.find((c) => c.tabela === "maquininhas" && c.op === op && c.metodo === op)?.args[0];
const salvar = () => fireEvent.click(screen.getByRole("button", { name: /^(Salvar|Atualizar) maquininha$/ }));
const nome = (v: string) => fireEvent.change(screen.getByLabelText(/^Nome/), { target: { value: v } });

beforeEach(() => {
  vi.clearAllMocks();
  sb.reset();
  sb.rpcResultado("get_user_empresa_id", { data: "emp-1", error: null });
  sb.resultado("empresa_config_comercial.select", { data: null, error: null });
});

describe("MaquininhaFormDialog", () => {
  it("pede nome e conta antes de gravar", () => {
    setup();
    salvar();
    expect(screen.getByRole("alert")).toHaveTextContent("Dê um nome");
    nome("Stone");
    salvar();
    expect(screen.getByRole("alert")).toHaveTextContent("Escolha a conta");
    expect(gravado("insert")).toBeUndefined();
  });

  it("recusa prazo fora do limite e taxa repetida", () => {
    setup(salva);
    fireEvent.change(screen.getAllByLabelText("Cai na conta em")[1], { target: { value: "" } });
    salvar();
    expect(screen.getByRole("alert")).toHaveTextContent("O prazo vai de 0 a 60 dias");
    fireEvent.change(screen.getAllByLabelText("Cai na conta em")[1], { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: "Taxa para mais parcelas" }));
    fireEvent.change(screen.getAllByLabelText("A partir de (parcelas)")[1], { target: { value: "1" } });
    salvar();
    expect(screen.getByRole("alert")).toHaveTextContent("repete a faixa de 1 parcela");
  });

  it("nova: conta única já escolhida, taxas de Propostas prontas e tudo gravado", async () => {
    sb.resultado("empresa_config_comercial.select", {
      data: { meios_recebimento: [{ id: "cartao", nome: "Cartão", taxa_pct: 0, faixas: { "1": 3.5, "2": 4.9 } }] },
      error: null,
    });
    const onOpenChange = setup(null, [contas[0]]);
    await waitFor(() => expect(screen.getAllByLabelText("Taxa (%)")).toHaveLength(2));
    nome("Stone");
    fireEvent.change(screen.getByLabelText("Taxa do débito (%)"), { target: { value: "1,5" } });
    fireEvent.click(screen.getByRole("radio", { name: "Tudo de uma vez" }));
    salvar();
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(gravado("insert")).toEqual({
      empresa_id: "emp-1",
      nome: "Stone",
      conta_id: "c1",
      taxa_debito: 1.5,
      dias_debito: 1,
      taxas_credito: { "1": 3.5, "2": 4.9 },
      dias_credito: 30,
      recebimento: "de_uma_vez",
    });
  });

  it("editar sem permissão avisa em vez de dizer que salvou", async () => {
    sb.resultado("maquininhas.update", { data: [], error: null });
    const onOpenChange = setup(salva);
    salvar();
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(gravado("update")).toMatchObject({ nome: "Do escritório", conta_id: "c2", recebimento: "de_uma_vez" });
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
