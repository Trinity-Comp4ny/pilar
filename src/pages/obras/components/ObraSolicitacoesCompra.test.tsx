import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { digitarData } from "@/test/digitarData";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CotacaoComPropostas } from "../hooks/useObraCotacoes";
import { ObraSolicitacoesCompra } from "./ObraSolicitacoesCompra";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));

const termos = {
  cotacao_id: "cotacao-1",
  descricao: "Cimento da fundação",
  fornecedor: "Fornecedor A",
  valor: 450,
  quantidade: 20,
  unidade: "sacos",
  condicao_pagamento: "À vista",
  prazo_entrega_dias: 3,
};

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
  comCotacao = false,
  podeAutorizar = false,
  autorizado = false,
  portalDisponivel = false,
  situacaoAceite = null,
  confirmado = false,
  recebido = 0,
}: {
  status?: string;
  canEdit?: boolean;
  podeDecidir?: boolean;
  motivo?: string | null;
  comCotacao?: boolean;
  podeAutorizar?: boolean;
  autorizado?: boolean;
  portalDisponivel?: boolean;
  situacaoAceite?: string | null;
  confirmado?: boolean;
  recebido?: number;
} = {}) {
  rpc.mockResolvedValue({
    data: {
      pode_decidir: podeDecidir,
      pode_autorizar: podeAutorizar,
      portal_disponivel: portalDisponivel,
      pode_receber: true,
      materiais: [{ id: "material-1", nome: "Cimento", unidade: "sacos" }],
      responsaveis: [{ id: "pessoa-1", nome: "Ana" }],
      pedidos: [
        {
          ...base,
          status,
          motivo,
          situacao_aceite: situacaoAceite,
          termos_compra: comCotacao ? termos : null,
          gasto_autorizado_em: autorizado ? "2026-12-07T15:00:00Z" : null,
          quantidade_recebida: recebido,
          quantidade_pedida: 20,
          unidade_recebimento: "sacos",
          material_recebimento_id: recebido > 0 ? "material-1" : null,
          confirmacao_fornecedor: confirmado
            ? { responsavel_nome: "Ana", previsao_entrega: "2027-01-18", referencia: "PED-32" }
            : null,
        },
      ],
    },
    error: null,
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/obras/obra-1?tab=cotacoes&pedido=pedido-1"]}>
        <ObraSolicitacoesCompra
          obraId="obra-1"
          canEdit={canEdit}
          cotacoes={[
            {
              id: "cotacao-1",
              descricao: termos.descricao,
              tipo: "item",
              status: "decidida",
              proposta_vencedora_id: "proposta-1",
              propostas: [{ id: "proposta-1" }],
            } as CotacaoComPropostas,
          ]}
        />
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

async function conferirAcao(acao: string, dados: Record<string, unknown>) {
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
    digitarData(screen.getByLabelText("Data de necessidade"), "2027-01-20");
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

  it("vincula uma cotação decidida à solicitação aprovada", async () => {
    montar({ status: "aprovado" });
    await screen.findByText("Solicitação aprovada", { exact: false });
    clicar("Vincular cotação");
    preencher("Cotação com proposta vencedora", "cotacao-1");
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Vincular cotação" }));
    await conferirAcao("vincular_cotacao", { id: "pedido-1", cotacao_id: "cotacao-1" });
  });

  it("confirma o gasto com a versão dos termos apresentados", async () => {
    montar({ status: "aprovado", comCotacao: true, podeAutorizar: true });
    await screen.findByRole("button", { name: "Autorizar gasto" });
    clicar("Autorizar gasto");
    expect(within(screen.getByRole("dialog")).getByText("Fornecedor A")).toBeInTheDocument();
    clicar("Confirmar autorização");
    await conferirAcao("autorizar_gasto", { id: "pedido-1", termos });
  });

  it("mantém a cotação visível e impede nova autorização após o gasto aprovado", async () => {
    montar({ status: "aprovado", comCotacao: true, podeAutorizar: true, autorizado: true });
    expect(await screen.findByRole("link", { name: termos.descricao })).toHaveAttribute(
      "href",
      "/obras/obra-1?tab=cotacoes&cotacao=cotacao-1"
    );
    expect(screen.queryByRole("button", { name: "Autorizar gasto" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Atualizar vínculo" })).not.toBeInTheDocument();
  });

  it("registra a confirmação com responsável, previsão e referência", async () => {
    montar({ status: "aprovado", comCotacao: true, autorizado: true });
    await screen.findByRole("button", { name: "Registrar confirmação do fornecedor" });
    clicar("Registrar confirmação do fornecedor");
    const confirmar = within(screen.getByRole("dialog")).getByRole("button", { name: "Registrar confirmação" });
    expect(confirmar).toBeDisabled();
    preencher("Responsável pelo recebimento", "pessoa-1");
    digitarData(screen.getByLabelText("Previsão de entrega"), "2027-01-18");
    preencher("Referência do fornecedor (opcional)", "PED-32");
    fireEvent.click(confirmar);
    await conferirAcao("confirmar_fornecedor", {
      id: "pedido-1",
      responsavel_id: "pessoa-1",
      previsao_entrega: "2027-01-18",
      referencia: "PED-32",
    });
  });

  it("mostra A receber e o responsável após a confirmação", async () => {
    montar({ status: "aprovado", comCotacao: true, autorizado: true, confirmado: true });
    expect(await screen.findByText(/A receber/)).toBeInTheDocument();
    expect(screen.getByText(/Recebimento: Ana.*PED-32/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Registrar confirmação do fornecedor" })).not.toBeInTheDocument();
  });

  it("registra só a quantidade conferida e impede enviar acima do saldo", async () => {
    montar({ status: "aprovado", comCotacao: true, autorizado: true, confirmado: true, recebido: 10 });
    await screen.findByText(/Recebido parcialmente.*10 sacos a receber/);
    clicar("Registrar recebimento");
    expect(screen.getByLabelText("Material no estoque")).toHaveValue("material-1");
    expect(screen.getByLabelText("Material no estoque")).toBeDisabled();
    digitarData(screen.getByLabelText("Data do recebimento"), "2027-01-18");
    preencher("Quantidade conferida", "11");
    expect(screen.getByRole("button", { name: "Dar entrada no estoque" })).toBeDisabled();
    preencher("Quantidade conferida", "6");
    clicar("Dar entrada no estoque");
    await conferirAcao("receber", {
      id: "pedido-1",
      material_id: "material-1",
      quantidade: "6",
      data: "2027-01-18",
      recebimento_id: expect.any(String),
    });
  });

  it("permite escolher o material na primeira entrega", async () => {
    montar({ status: "aprovado", comCotacao: true, autorizado: true, confirmado: true });
    await screen.findByRole("button", { name: "Registrar recebimento" });
    clicar("Registrar recebimento");
    preencher("Material no estoque", "material-1");
    expect(screen.getByLabelText("Material no estoque")).toHaveValue("material-1");
  });

  it("mostra o pedido concluído e oculta nova entrada quando o saldo zera", async () => {
    montar({ status: "aprovado", comCotacao: true, autorizado: true, confirmado: true, recebido: 20 });
    expect(await screen.findByText("Recebido · 20 sacos")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Registrar recebimento" })).not.toBeInTheDocument();
  });

  it("envia a compra vinculada para aprovação do cliente", async () => {
    montar({ status: "aprovado", comCotacao: true, portalDisponivel: true });
    await screen.findByRole("button", { name: "Pedir aprovação ao cliente" });
    clicar("Pedir aprovação ao cliente");
    await conferirAcao("enviar_ao_cliente", { id: "pedido-1" });
  });

  it("aguarda o cliente ao encaminhar e libera o gasto após o aceite", async () => {
    const opcoes = { status: "aprovado", comCotacao: true, portalDisponivel: true, podeAutorizar: true };
    const tela = montar({ ...opcoes, situacaoAceite: "pendente" });
    expect(await screen.findByText("Aguardando aprovação do cliente")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Autorizar gasto" })).not.toBeInTheDocument();
    tela.unmount();

    montar({ ...opcoes, situacaoAceite: "aprovado" });
    expect(await screen.findByText("Aprovado pelo cliente")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Autorizar gasto" })).toBeEnabled();
  });
});
