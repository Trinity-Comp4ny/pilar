import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObraSolicitacoesCompra } from "./ObraSolicitacoesCompra";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));

const base = {
  id: "pedido-1",
  descricao: "Cimento",
  quantidade: 20,
  unidade: "sacos",
  necessidade_em: "2027-01-15",
  motivo: null,
};

function montar({
  status = "a_pedir",
  canEdit = true,
  podeDecidir = true,
  motivo = null,
}: { status?: string; canEdit?: boolean; podeDecidir?: boolean; motivo?: string | null } = {}) {
  rpc.mockResolvedValue({
    data: { pode_decidir: podeDecidir, pedidos: [{ ...base, status, motivo }] },
    error: null,
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/obras/obra-1?tab=cotacoes&pedido=pedido-1"]}>
        <ObraSolicitacoesCompra obraId="obra-1" canEdit={canEdit} />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

function clicar(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function preencher(rotulo: string, value: string) {
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value } });
}

async function conferirAcao(acao: string, dados: Record<string, string>) {
  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith("rpc_obra_solicitacao_compra", {
      p_obra_id: "obra-1",
      p_acao: acao,
      p_dados: expect.objectContaining(dados),
    })
  );
}

describe("ObraSolicitacoesCompra", () => {
  beforeEach(() => rpc.mockReset());

  it("foca a solicitação indicada pelo aviso e encaminha para aprovação", async () => {
    montar();
    await screen.findByText("Cimento");
    expect(screen.getByRole("listitem")).toHaveFocus();
    clicar("Enviar para aprovação");
    await conferirAcao("enviar", { id: "pedido-1" });
  });

  it("registra uma necessidade com material, quantidade, unidade e prazo", async () => {
    montar();
    clicar("Nova solicitação");
    preencher("Material ou serviço", "Areia");
    preencher("Quantidade", "3");
    preencher("Unidade", "m³");
    preencher("Data de necessidade", "2027-01-20");
    clicar("Salvar");
    await conferirAcao("criar", {
      descricao: "Areia",
      quantidade: "3",
      unidade: "m³",
      necessidade_em: "2027-01-20",
    });
  });

  it("oferece aprovação à gestão e informa o identificador da solicitação", async () => {
    montar({ status: "aguardando" });
    await screen.findByText("Cimento");
    clicar("Aprovar solicitação");
    await conferirAcao("aprovar", { id: "pedido-1" });
  });

  it("esconde as ações de decisão para quem não pode aprovar", async () => {
    montar({ status: "aguardando", podeDecidir: false });
    await screen.findByText("Cimento");
    expect(screen.queryByRole("button", { name: "Aprovar solicitação" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Devolver" })).not.toBeInTheDocument();
  });

  it("exige o motivo e devolve a solicitação para ajuste", async () => {
    montar({ status: "aguardando" });
    await screen.findByText("Cimento");
    clicar("Devolver");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Devolver" })).toBeDisabled();
    preencher("Motivo", "Rever a quantidade");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Devolver" }));
    await conferirAcao("devolver", { id: "pedido-1", motivo: "Rever a quantidade" });
  });

  it("abre o formulário preenchido e ajusta uma solicitação devolvida", async () => {
    montar({ status: "devolvido", motivo: "Rever a quantidade" });
    await screen.findByText("Rever a quantidade");
    clicar("Corrigir solicitação");
    expect(screen.getByLabelText("Material ou serviço")).toHaveValue("Cimento");
    preencher("Quantidade", "15");
    clicar("Salvar");
    await conferirAcao("ajustar", { id: "pedido-1", quantidade: "15" });
  });

  it("mantém o formulário aberto quando o pedido falha", async () => {
    montar();
    await screen.findByText("Cimento");
    clicar("Nova solicitação");
    preencher("Material ou serviço", "Areia");
    preencher("Quantidade", "2");
    preencher("Unidade", "m³");
    rpc.mockResolvedValueOnce({ data: null, error: new Error("Falha de rede") });
    clicar("Salvar");
    await waitFor(() => expect(screen.getByRole("button", { name: "Salvar" })).toBeEnabled());
    expect(screen.getByLabelText("Material ou serviço")).toHaveValue("Areia");
  });
});
