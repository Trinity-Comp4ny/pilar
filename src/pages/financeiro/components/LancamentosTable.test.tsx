import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { sb } from "../testing/supabaseMock";
import type { Lancamento } from "../hooks/useLancamentosUnified";
import { defaultFilters } from "./lancamentosFilters";

// Ações sobre lançamentos na lista (layout mobile, que não é virtualizado):
// marcar como pago/recebido com a data real, excluir com confirmação, erro do
// servidor e quem não pode editar.

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("../testing/supabaseMock")).sb.client,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
// O gesto real, sem o carregamento sob demanda (que só existe em tela de toque).
vi.mock("@/components/mobile/SwipeRow", async () => ({
  SwipeRow: (await import("@/components/mobile/SwipeRowImpl")).SwipeRowImpl,
}));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => true }));
vi.mock("@/components/ui/select", async () => await import("../testing/nativeSelect"));
vi.mock("@/hooks/useContasOpcoes", () => ({
  useContasOpcoes: () => [
    { id: "conta-1", nome: "Itaú PJ" },
    { id: "conta-2", nome: "Nubank" },
  ],
}));

const acesso = { canEdit: true };
vi.mock("@/hooks/useFeatureAccess", () => ({
  useFeatureAccess: () => ({ canView: true, canEdit: acesso.canEdit, isViewerOnly: !acesso.canEdit, isAdmin: false }),
}));

let itens: Lancamento[] = [];
vi.mock("../hooks/useLancamentosPaginados", () => ({
  useLancamentosPaginados: () => ({
    data: itens,
    isLoading: false,
    isFetching: false,
    isFetchingNextPage: false,
    hasNextPage: false,
    fetchNextPage: vi.fn(),
    refetch: vi.fn(),
  }),
}));
vi.mock("../hooks/useLancamentosFiltersData", () => ({
  useLancamentosFiltersData: () => ({ categorias: [], projetos: [], clientes: [], fornecedores: [], contas: [] }),
}));
vi.mock("../hooks/useGruposParcelaResumo", () => ({ useGruposParcelaResumo: () => new Map() }));
vi.mock("../hooks/useParcelasDosGrupos", () => ({ useParcelasDosGrupos: () => new Map() }));
vi.mock("./LancamentosFilterBar", () => ({ LancamentosFilterBar: () => null }));
// Detalhe simplificado: expõe o "Excluir" que a tabela recebe.
vi.mock("./LancamentoDetailSheet", () => ({
  LancamentoDetailSheet: ({
    lancamento,
    open,
    onDelete,
  }: {
    lancamento: Lancamento | null;
    open: boolean;
    onDelete: (l: Lancamento) => void;
  }) =>
    open && lancamento ? (
      <button type="button" onClick={() => onDelete(lancamento)}>
        detalhe-excluir
      </button>
    ) : null,
}));

import { toast } from "sonner";
import { LancamentosTable } from "./LancamentosTable";

const TZ_ORIGINAL = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "America/Sao_Paulo";
});
afterAll(() => {
  process.env.TZ = TZ_ORIGINAL;
});

function lanc(p: Partial<Lancamento>): Lancamento {
  return {
    id: "d-1",
    tipo: "despesa",
    data_vencimento: "2026-11-05",
    data_efetivacao: null,
    data_competencia: null,
    descricao: "Aluguel",
    valor: 3000,
    status: "Pendente",
    categoria_id: null,
    categoria_nome: null,
    projeto_id: null,
    projeto_nome: null,
    centro_custo_id: null,
    conta_id: null,
    conta_nome: null,
    contraparte_id: null,
    contraparte_tipo: null,
    contraparte_nome: null,
    forma_pagamento: null,
    cartao_id: null,
    parcela_numero: null,
    parcela_total: null,
    grupo_parcela: null,
    grupo_tipo: null,
    grupo_status: null,
    grupo_total_original: null,
    tags: null,
    transferencia_par_id: null,
    ...p,
  };
}

const resumo = {
  totalCount: 0,
  recebido: 0,
  aReceber: 0,
  pago: 0,
  aPagar: 0,
  receitas: 0,
  despesas: 0,
  saldo: 0,
  atrasadosCount: 0,
  atrasadosPagar: 0,
  atrasadosReceber: 0,
};

function setup() {
  const onMutated = vi.fn();
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <LancamentosTable resumo={resumo} filters={defaultFilters} onFiltersChange={vi.fn()} onMutated={onMutated} />
    </QueryClientProvider>
  );
  return { onMutated };
}

// A ação fica aria-hidden até a linha ser deslizada; localiza pelo texto.
/** Arrasta a linha com o dedo e solta: direita dá baixa, esquerda exclui. */
function deslizar(linha: HTMLElement, lado: "direita" | "esquerda", distancia = 100) {
  const el = linha.parentElement as HTMLElement;
  const toque = { pointerType: "touch", pointerId: 1, clientY: 10 };
  fireEvent.pointerDown(el, { ...toque, clientX: 200 });
  fireEvent.pointerMove(el, { ...toque, clientX: lado === "direita" ? 200 + distancia : 200 - distancia });
  fireEvent.pointerUp(el, toque);
}
const darBaixa = () => deslizar(screen.getAllByRole("button", { name: /, (despesa|receita),/ })[0], "direita");

beforeEach(() => {
  vi.clearAllMocks();
  sb.reset();
  acesso.canEdit = true;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 10, 22, 30)); // 22h30 em SP: em UTC já é dia 11
  sb.resultado("despesas.update", { data: null, error: null });
  sb.resultado("receitas.update", { data: null, error: null });
  sb.rpcResultado("rpc_soft_delete", { data: null, error: null });
  sb.rpcResultado("rpc_restaurar", { data: null, error: null });
});

const escolherConta = (id: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: "Conta" }), { target: { value: id } });
afterEach(() => vi.useRealTimers());

describe("LancamentosTable: marcar pago/recebido", () => {
  beforeEach(() => sb.rpcResultado("rpc_registrar_pagamento", { data: "d-1", error: null }));

  it("despesa: pede a data (hoje local) e grava Pago com a data de pagamento", async () => {
    itens = [lanc({})];
    const { onMutated } = setup();
    darBaixa();
    expect(screen.getByRole("heading", { name: /^Registrar (pagamento|recebimento)$/ })).toBeInTheDocument();
    expect(sb.de("despesas", "update")).toHaveLength(0);

    escolherConta("conta-1");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(onMutated).toHaveBeenCalled());
    expect(sb.argsRpc("rpc_registrar_pagamento")).toMatchObject({
      p_tipo: "despesa",
      p_id: "d-1",
      p_data: "2026-11-10",
      p_conta: "conta-1",
      p_principal: lanc({}).valor,
      p_saldo: lanc({}).valor,
    });
    expect(toast.success).toHaveBeenCalledWith("Pagamento registrado", expect.objectContaining({ duration: 8000 }));
  });

  const clicarDesfazer = () =>
    (vi.mocked(toast.success).mock.calls.at(-1)![1] as unknown as { action: { onClick: () => void } }).action.onClick();

  it("desfazer volta a situação, tira a data e a conta que veio do diálogo", async () => {
    itens = [lanc({})];
    const { onMutated } = setup();
    darBaixa();
    escolherConta("conta-1");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(onMutated).toHaveBeenCalledTimes(1));
    clicarDesfazer();
    await waitFor(() => expect(onMutated).toHaveBeenCalledTimes(2));
    expect(sb.de("despesas", "update")[0].args[0]).toEqual({
      status: "Pendente",
      data_pagamento: null,
      conta_id: null,
    });
    expect(toast.success).toHaveBeenLastCalledWith("Pagamento desfeito");
  });

  it("desfazer que falha avisa e recarrega a lista", async () => {
    itens = [lanc({ conta_id: "conta-9" })];
    const { onMutated } = setup();
    darBaixa();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(onMutated).toHaveBeenCalledTimes(1));
    sb.resultado("despesas.update", { data: null, error: { message: "x" } });
    clicarDesfazer();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Não foi possível desfazer", expect.anything()));
    expect(sb.de("despesas", "update")[0].args[0]).toEqual({
      status: "Pendente",
      data_pagamento: null,
      conta_id: "conta-9",
    });
    expect(onMutated).toHaveBeenCalledTimes(2);
  });

  it("receita: grava Recebido com a data de recebimento", async () => {
    itens = [lanc({ id: "r-1", tipo: "receita", descricao: "Honorários", conta_id: "conta-2" })];
    const { onMutated } = setup();
    darBaixa();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(onMutated).toHaveBeenCalled());
    // Já tem conta: vem preenchida.
    expect(sb.argsRpc("rpc_registrar_pagamento")).toMatchObject({
      p_tipo: "receita",
      p_data: "2026-11-10",
      p_conta: "conta-2",
    });
  });

  it("sem conta escolhida não grava e explica o motivo (B7)", async () => {
    itens = [lanc({})];
    const { onMutated } = setup();
    darBaixa();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Escolha a conta", expect.anything()));
    expect(sb.de("despesas", "update")).toHaveLength(0);
    expect(onMutated).not.toHaveBeenCalled();
  });

  const registrar = async (campos: Record<string, string>) => {
    darBaixa();
    if (Object.keys(campos).length > 1)
      fireEvent.click(screen.getByRole("button", { name: "Juros, multa ou desconto" }));
    for (const [nome, valor] of Object.entries(campos))
      fireEvent.change(screen.getByLabelText(nome), { target: { value: valor } });
    escolherConta("conta-1");
  };

  it("parte do valor: mostra o que fica em aberto, grava o parcial e o desfazer exclui só ele", async () => {
    sb.rpcResultado("rpc_registrar_pagamento", { data: "parcial-1", error: null });
    itens = [lanc({ valor: 1000 })];
    const { onMutated } = setup();
    await registrar({ "Valor pago": "60000" });
    expect(screen.getByText(/Fica em aberto/)).toHaveTextContent("400,00");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(onMutated).toHaveBeenCalledTimes(1));
    expect(sb.argsRpc("rpc_registrar_pagamento")).toMatchObject({ p_principal: 600, p_saldo: 1000 });
    expect(toast.success).toHaveBeenCalledWith("Pagamento parcial registrado", expect.anything());
    clicarDesfazer();
    await waitFor(() => expect(onMutated).toHaveBeenCalledTimes(2));
    expect(sb.argsRpc("rpc_soft_delete")).toEqual({ p_tabela: "despesas", p_id: "parcial-1" });
    expect(sb.de("despesas", "update")).toHaveLength(0);
  });

  it("juros e desconto mudam o que sai da conta, não a dívida", async () => {
    itens = [lanc({ valor: 1000 })];
    setup();
    await registrar({ "Valor pago": "100000", Juros: "2000", Desconto: "500" });
    expect(screen.getByText(/Sai da conta/)).toHaveTextContent("1.015,00");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    await waitFor(() =>
      expect(sb.argsRpc("rpc_registrar_pagamento")).toMatchObject({ p_principal: 1000, p_juros: 20, p_desconto: 5 })
    );
  });

  it("valor acima do que falta não grava", async () => {
    itens = [lanc({ valor: 1000 })];
    setup();
    await registrar({ "Valor pago": "100001" });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Confira o valor", expect.anything()));
    expect(sb.argsRpc("rpc_registrar_pagamento")).toBeUndefined();
  });

  it("cancelar a confirmação não grava", () => {
    itens = [lanc({})];
    setup();
    darBaixa();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(sb.de("despesas", "update")).toHaveLength(0);
  });

  it("erro do servidor avisa e mantém a confirmação aberta", async () => {
    sb.rpcResultado("rpc_registrar_pagamento", { data: null, error: { message: "permission denied" } });
    itens = [lanc({})];
    const { onMutated } = setup();
    darBaixa();
    escolherConta("conta-1");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Não foi possível registrar o pagamento", expect.anything())
    );
    expect(onMutated).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: /^Registrar (pagamento|recebimento)$/ })).toBeInTheDocument();
  });

  it("sem permissão de edição o gesto não faz nada", () => {
    acesso.canEdit = false;
    itens = [lanc({})];
    setup();
    darBaixa();
    deslizar(screen.getByRole("button", { name: /, despesa,/ }), "esquerda");
    expect(screen.queryByRole("heading", { name: /^Registrar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("deslizar para a esquerda pede confirmação antes de excluir", () => {
    itens = [lanc({})];
    setup();
    deslizar(screen.getByRole("button", { name: /, despesa,/ }), "esquerda");
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Dá para desfazer logo em seguida");
    expect(sb.argsRpc("rpc_soft_delete")).toBeUndefined();
  });
});

describe("LancamentosTable: excluir", () => {
  function abrirExclusao(descricao: string) {
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${descricao},`) }));
    fireEvent.click(screen.getByRole("button", { name: "detalhe-excluir" }));
    return screen.getByRole("alertdialog");
  }

  it("despesa: confirma e exclui pelo id", async () => {
    itens = [lanc({})];
    const { onMutated } = setup();
    const dlg = abrirExclusao("Aluguel");
    expect(within(dlg).getByText(/^Excluir despesa “.+”\?$/)).toBeInTheDocument();
    expect(sb.argsRpc("rpc_soft_delete")).toBeUndefined();
    fireEvent.click(within(dlg).getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(onMutated).toHaveBeenCalled());
    // Soft delete (reversível), nunca DELETE físico.
    expect(sb.argsRpc("rpc_soft_delete")).toEqual({ p_tabela: "despesas", p_id: "d-1" });
    expect(sb.de("despesas", "delete")).toHaveLength(0);
    expect(toast.success).toHaveBeenCalledWith("Lançamento excluído", {
      action: { label: "Desfazer", onClick: expect.any(Function) },
    });
  });

  it("Desfazer restaura o lançamento excluído", async () => {
    itens = [lanc({})];
    const { onMutated } = setup();
    const dlg = abrirExclusao("Aluguel");
    fireEvent.click(within(dlg).getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const opts = vi.mocked(toast.success).mock.calls[0][1] as unknown as { action: { onClick: () => void } };
    opts.action.onClick();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Lançamento restaurado"));
    expect(sb.argsRpc("rpc_restaurar")).toEqual({ p_tabela: "despesas", p_id: "d-1" });
    expect(onMutated).toHaveBeenCalledTimes(2);
  });

  it("parcela avisa que só ela será excluída", () => {
    itens = [lanc({ grupo_parcela: "g1", parcela_numero: 2, parcela_total: 3 })];
    setup();
    const dlg = abrirExclusao("Aluguel");
    expect(within(dlg).getByText(/Apenas esta parcela será excluída/)).toBeInTheDocument();
  });

  it("transferência usa a RPC de exclusão (apaga os dois lados)", async () => {
    sb.rpcResultado("rpc_excluir_transferencia", { data: null, error: null });
    itens = [lanc({ id: "t-1", tipo: "transferencia", descricao: "Reserva" })];
    const { onMutated } = setup();
    const dlg = abrirExclusao("Reserva");
    fireEvent.click(within(dlg).getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(onMutated).toHaveBeenCalled());
    expect(sb.argsRpc("rpc_excluir_transferencia")).toEqual({ p_id: "t-1" });
    expect(sb.argsRpc("rpc_soft_delete")).toBeUndefined();
  });

  it("cancelar não exclui", () => {
    itens = [lanc({})];
    setup();
    const dlg = abrirExclusao("Aluguel");
    fireEvent.click(within(dlg).getByRole("button", { name: "Cancelar" }));
    expect(sb.argsRpc("rpc_soft_delete")).toBeUndefined();
  });

  it("erro do servidor avisa e não recarrega", async () => {
    sb.rpcResultado("rpc_soft_delete", { data: null, error: { message: "foreign key" } });
    itens = [lanc({})];
    const { onMutated } = setup();
    const dlg = abrirExclusao("Aluguel");
    fireEvent.click(within(dlg).getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Falha ao excluir", expect.anything()));
    expect(onMutated).not.toHaveBeenCalled();
  });

  it("linha barrada pelo banco (RLS ou já excluída) avisa falha em vez de sucesso", async () => {
    sb.rpcResultado("rpc_soft_delete", { data: null, error: { message: "Registro não encontrado", code: "P0002" } });
    itens = [lanc({})];
    const { onMutated } = setup();
    const dlg = abrirExclusao("Aluguel");
    fireEvent.click(within(dlg).getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Falha ao excluir", expect.anything()));
    expect(toast.success).not.toHaveBeenCalled();
    expect(onMutated).not.toHaveBeenCalled();
  });
});
