import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { sb } from "../testing/supabaseMock";
import { campoSelect } from "../testing/dom";
import type { Maquininha } from "@/lib/maquininha";
import type { Lancamento } from "../hooks/useLancamentosUnified";

// Formulário de receita/despesa: é por aqui que todo dinheiro entra no sistema.
// Cobre o caminho feliz (payload exato), cada campo obrigatório, valores
// inválidos, parcelamento (soma fecha no centavo), recorrência, rateio, erro do
// servidor (form continua aberto com os dados) e duplicata.

vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("../testing/supabaseMock")).sb.client,
}));
vi.mock("@/components/ui/select", async () => await import("../testing/nativeSelect"));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/analytics", () => ({ analytics: { track: vi.fn() } }));
vi.mock("@/components/forms/CampoCriavel", async () => await import("../testing/nativeSelect"));
vi.mock("@/hooks/useCadastroRapido", () => ({ useCadastroRapido: () => vi.fn() }));

let lido: Record<string, unknown> = {};
vi.mock("./LerComprovante", () => ({
  LerComprovante: (p: {
    arquivo: File;
    onLido: (c: unknown, arquivo: File) => void;
    onFornecedorCriado: (id: string) => void;
  }) => (
    <>
      <button type="button" onClick={() => p.onLido(lido, p.arquivo)}>
        ler comprovante
      </button>
      <button type="button" onClick={() => p.onFornecedorCriado("forn-1")}>
        fornecedor criado
      </button>
    </>
  ),
}));

const checkDuplicates = vi.fn();
vi.mock("@/lib/duplicateCheck", () => ({ checkDuplicates: (...a: unknown[]) => checkDuplicates(...a) }));

const aux = {
  categorias: [{ id: "cat-1", nome: "Honorários" }],
  projetos: [
    { id: "proj-1", nome: "Residencial Aurora", cliente_id: "cli-1" },
    { id: "proj-2", nome: "Galpão Norte", cliente_id: "cli-2" },
  ],
  contas: [
    { id: "conta-1", nome: "Itaú PJ" },
    { id: "conta-2", nome: "Nubank" },
  ],
  cartoes: [
    { id: "cartao-cred", nome: "Visa Empresa", tipo: "credito", dia_fechamento: 10, dia_vencimento: 20 },
    { id: "cartao-deb", nome: "Débito Itaú", tipo: "debito", dia_fechamento: null, dia_vencimento: null },
  ],
  clientes: [
    { id: "cli-1", nome: "Construtora Alfa", chaves_pix: [] },
    { id: "cli-2", nome: "Beta Engenharia", chaves_pix: [] },
  ],
  fornecedores: [{ id: "forn-1", nome: "Papelaria Central" }],
  centrosCusto: [
    { id: "cc-1", nome: "Estrutural", codigo: "01" },
    { id: "cc-2", nome: "Hidráulica", codigo: "02" },
  ],
  maquininhas: [] as Maquininha[],
  loading: false,
};
vi.mock("../hooks/useFinanceAuxData", () => ({ useFinanceAuxData: () => aux }));

import { toast } from "sonner";
import { LancamentoFormDialog } from "./LancamentoFormDialog";

type Props = Partial<React.ComponentProps<typeof LancamentoFormDialog>>;

function setup(props: Props = {}) {
  const onOpenChange = vi.fn();
  const onSaved = vi.fn();
  render(
    <LancamentoFormDialog
      open
      tipo="despesa"
      onOpenChange={onOpenChange}
      onSaved={onSaved}
      lancamento={null}
      {...props}
    />
  );
  return { onOpenChange, onSaved };
}

const salvar = () => fireEvent.click(screen.getByRole("button", { name: /^(Salvar|Atualizar)$/ }));
const descricao = (v: string) =>
  fireEvent.change(screen.getByPlaceholderText("Ex: Honorários projeto A"), { target: { value: v } });
// MoneyInput: dígitos entram como centavos ("123456" → "R$ 1.234,56").
const valor = (digitos: string) =>
  fireEvent.change(screen.getByPlaceholderText("R$ 0,00"), { target: { value: digitos } });
// "Mais detalhes" começa recolhido; abrir é idempotente (não fecha se já está aberto).
const abrirMais = () => {
  const gatilho = screen.getByRole("button", { name: /Mais detalhes/ });
  if (gatilho.getAttribute("aria-expanded") !== "true") fireEvent.click(gatilho);
};
const parcelas = (n: string) => {
  abrirMais();
  fireEvent.change(screen.getByRole("spinbutton"), { target: { value: n } });
};
const escolher = (rotulo: string | RegExp, value: string) => {
  abrirMais();
  fireEvent.change(campoSelect(rotulo), { target: { value } });
};
// Status e periodicidade (S3/R14): chips em vez de dropdown.
const escolherRadio = (nome: string | RegExp) => {
  abrirMais();
  fireEvent.click(screen.getByRole("radio", { name: nome }));
};

type Row = Record<string, unknown>;
// Criação passa por rpc_lancamentos_criar (linhas + rateio numa transação só).
const chamadasCriar = (tabela = "despesas") =>
  sb.client.rpc.mock.calls.filter(
    (c) =>
      c[0] === "rpc_lancamentos_criar" &&
      (c[1] as { p_tipo: string }).p_tipo === (tabela === "receitas" ? "receita" : "despesa")
  );
const linhasInseridas = (tabela = "despesas") =>
  ((chamadasCriar(tabela)[0]?.[1] as { p_linhas?: Row[] } | undefined)?.p_linhas ?? []) as Row[];

beforeAll(() => {
  // Checkbox do Radix mede o tamanho com ResizeObserver; o jsdom não tem.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

// Intl usa espaço não separável depois do "R$".
const valorDoCampo = () => (screen.getByPlaceholderText("R$ 0,00") as HTMLInputElement).value.replace(/\s/g, " ");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 10, 9, 0)); // 10/11/2026
  vi.clearAllMocks();
  sb.reset();
  sb.rpcResultado("rpc_lancamentos_criar", { data: ["d-1"], error: null });
  checkDuplicates.mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("LancamentoFormDialog: validação (nada é gravado)", () => {
  it("form vazio mostra erro de descrição e de valor", async () => {
    setup();
    salvar();
    expect(await screen.findByText("Descrição obrigatória")).toBeInTheDocument();
    expect(screen.getByText("Valor obrigatório")).toBeInTheDocument();
    expect(sb.client.from).not.toHaveBeenCalled();
    expect(sb.client.rpc).not.toHaveBeenCalled();
  });

  it("só a descrição preenchida e valor vazio: erro no valor e não salva", async () => {
    const { onOpenChange, onSaved } = setup();
    descricao("Aluguel escritório");
    salvar();
    expect(await screen.findByText("Valor obrigatório")).toBeInTheDocument();
    expect(screen.queryByText("Descrição obrigatória")).not.toBeInTheDocument();
    expect(chamadasCriar("despesas")).toHaveLength(0);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("só o valor preenchido e descrição vazia: erro na descrição", async () => {
    setup();
    valor("15000");
    salvar();
    expect(await screen.findByText("Descrição obrigatória")).toBeInTheDocument();
    expect(chamadasCriar("despesas")).toHaveLength(0);
  });

  it("valor zero (R$ 0,00) é recusado", async () => {
    setup();
    descricao("Taxa");
    valor("000");
    salvar();
    expect(await screen.findByText("Valor deve ser maior que zero")).toBeInTheDocument();
    expect(chamadasCriar("despesas")).toHaveLength(0);
  });

  it.each(["0", "61", "-3"])("parcelas = %s é recusado com mensagem visível", async (n) => {
    setup();
    descricao("Notebook");
    valor("500000");
    parcelas(n);
    // O navegador já barra pelo min/max nativo; o submit direto cobre o caso em
    // que a validação nativa não roda e confere a mensagem do próprio form.
    expect(screen.getByRole("spinbutton")).toHaveAttribute("min", "1");
    expect(screen.getByRole("spinbutton")).toHaveAttribute("max", "60");
    fireEvent.submit(screen.getByRole("spinbutton").closest("form") as HTMLFormElement);
    expect(await screen.findByText("Parcelas deve ser entre 1 e 60")).toBeInTheDocument();
    expect(chamadasCriar("despesas")).toHaveLength(0);
  });

  it("despesa marcada como Pago sem conta exige a conta", async () => {
    setup();
    descricao("Energia");
    valor("32000");
    escolherRadio("Pago");
    salvar();
    expect(await screen.findByText("Conta obrigatória para lançamentos efetivados")).toBeInTheDocument();
    expect(chamadasCriar("despesas")).toHaveLength(0);
  });

  it("receita Recebida sem conta exige a conta", async () => {
    setup({ tipo: "receita" });
    descricao("Honorários");
    valor("1000000");
    escolherRadio("Recebida");
    salvar();
    expect(await screen.findByText("Conta obrigatória para lançamentos efetivados")).toBeInTheDocument();
    expect(chamadasCriar("receitas")).toHaveLength(0);
  });

  it("pago no cartão de débito sem escolher o cartão mostra o motivo (o campo conta some nesse modo)", async () => {
    setup();
    descricao("Passagem aérea");
    valor("89000");
    escolher("Forma de pagamento", "Cartão de Débito");
    escolher("Cartão de Débito", ""); // o único cartão já vem escolhido
    escolherRadio("Pago");
    salvar();
    expect(await screen.findByText("Conta obrigatória para lançamentos efetivados")).toBeInTheDocument();
    expect(chamadasCriar("despesas")).toHaveLength(0);
  });

  it("cartão de crédito mostra só cartões de crédito; débito só de débito", () => {
    setup();
    escolher("Forma de pagamento", "Cartão de Crédito");
    const opcoesCredito = Array.from(campoSelect("Cartão de Crédito").options).map((o) => o.textContent);
    expect(opcoesCredito).toContain("Visa Empresa");
    expect(opcoesCredito).not.toContain("Débito Itaú");

    escolher("Forma de pagamento", "Cartão de Débito");
    const opcoesDebito = Array.from(campoSelect("Cartão de Débito").options).map((o) => o.textContent);
    expect(opcoesDebito).toContain("Débito Itaú");
    expect(opcoesDebito).not.toContain("Visa Empresa");
  });
});

describe("LancamentoFormDialog: criação", () => {
  it("despesa simples grava o payload exato e fecha", async () => {
    const { onOpenChange, onSaved } = setup();
    descricao("Aluguel escritório");
    valor("123456");
    escolher("Conta", "conta-1");
    escolher("Forma de pagamento", "Boleto");
    salvar();

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    const rows = linhasInseridas();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      data_vencimento: "2026-11-10",
      data_pagamento: null,
      data_competencia: "2026-11-10",
      descricao: "Aluguel escritório",
      valor: 1234.56,
      status: "Pendente",
      forma_pagamento: "Boleto",
      categoria_id: null,
      projeto_id: null,
      conta_id: "conta-1",
      cartao_id: null,
      fornecedor_id: null,
      centro_custo_id: null,
      nota_fiscal: null,
      observacao: null,
      grupo_parcela: null,
      parcela_numero: null,
      parcela_total: null,
      recorrente: false,
      periodicidade: null,
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(toast.success).toHaveBeenCalledWith("Despesa cadastrada", { description: "1 registro(s) criado(s)" });
  });

  it("despesa paga grava data de pagamento = vencimento", async () => {
    const { onSaved } = setup();
    descricao("Energia");
    valor("32000");
    escolherRadio("Pago");
    escolher("Conta", "conta-2");
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(linhasInseridas()[0]).toMatchObject({ status: "Pago", data_pagamento: "2026-11-10", conta_id: "conta-2" });
  });

  it("receita recebida vai para a tabela receitas com status Recebido e cliente", async () => {
    const { onSaved } = setup({ tipo: "receita" });
    descricao("Honorários projeto A");
    valor("1500000");
    escolherRadio("Recebida");
    escolher("Conta", "conta-1");
    escolher("Cliente (pagante)", "cli-1");
    salvar();

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(chamadasCriar("despesas")).toHaveLength(0);
    const [row] = linhasInseridas("receitas");
    expect(row).toMatchObject({
      valor: 15000,
      status: "Recebido",
      data_recebimento: "2026-11-10",
      cliente_id: "cli-1",
      conta_id: "conta-1",
    });
    expect(row).not.toHaveProperty("cartao_id");
    expect(toast.success).toHaveBeenCalledWith("Receita cadastrada", expect.anything());
  });

  it("receita: escolher projeto preenche o cliente dono do projeto", async () => {
    const { onSaved } = setup({ tipo: "receita" });
    descricao("Medição 1");
    valor("100000");
    abrirMais();
    escolher("Projeto", "proj-2");
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(linhasInseridas("receitas")[0]).toMatchObject({ projeto_id: "proj-2", cliente_id: "cli-2" });
  });

  it("parcelado em 3x de R$ 100,00 fecha no centavo (33,33 + 33,33 + 33,34)", async () => {
    const { onSaved } = setup();
    descricao("Software");
    valor("10000");
    parcelas("3");
    escolherRadio("Pago");
    escolher("Conta", "conta-1");
    salvar();

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const rows = linhasInseridas();
    expect(rows.map((r) => r.valor)).toEqual([33.33, 33.33, 33.34]);
    expect(Math.round(rows.reduce((a, r) => a + (r.valor as number), 0) * 100)).toBe(10000);
    expect(rows.map((r) => r.descricao)).toEqual(["Software (1/3)", "Software (2/3)", "Software (3/3)"]);
    expect(rows.map((r) => r.data_vencimento)).toEqual(["2026-11-10", "2026-12-10", "2027-01-10"]);
    expect(rows.map((r) => r.parcela_numero)).toEqual([1, 2, 3]);
    expect(rows.every((r) => r.parcela_total === 3)).toBe(true);
    const grupo = rows[0].grupo_parcela;
    expect(typeof grupo).toBe("string");
    expect(rows.every((r) => r.grupo_parcela === grupo)).toBe(true);
    // Só a primeira parcela fica paga; as futuras nascem pendentes.
    expect(rows.map((r) => r.status)).toEqual(["Pago", "Pendente", "Pendente"]);
    expect(rows.map((r) => r.data_pagamento)).toEqual(["2026-11-10", null, null]);
    // Competência de todas = vencimento da primeira (regra atual do form).
    expect(rows.every((r) => r.data_competencia === "2026-11-10")).toBe(true);
    expect(toast.success).toHaveBeenCalledWith("Despesa cadastrada", { description: "3 registro(s) criado(s)" });
  });

  it.each([
    ["100000", 12, 100000],
    ["99999", 7, 99999],
    ["1", 2, 1],
    ["123456789", 60, 123456789],
  ])("parcelamento de %s centavos em %ix soma exatamente o total", async (digitos, n, centavos) => {
    const { onSaved } = setup();
    descricao("Equipamento");
    valor(digitos);
    parcelas(String(n));
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const rows = linhasInseridas();
    expect(rows).toHaveLength(n);
    const soma = rows.reduce((a, r) => a + Math.round((r.valor as number) * 100), 0);
    expect(soma).toBe(centavos);
    // Nenhuma parcela com mais de 2 casas decimais.
    expect(rows.every((r) => Math.abs((r.valor as number) * 100 - Math.round((r.valor as number) * 100)) < 1e-6)).toBe(
      true
    );
  });

  it("parcela com vencimento dia 31 cai no último dia dos meses curtos", async () => {
    vi.setSystemTime(new Date(2027, 0, 31, 9, 0)); // 31/01/2027
    const { onSaved } = setup();
    descricao("Seguro");
    valor("30000");
    parcelas("3");
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(linhasInseridas().map((r) => r.data_vencimento)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
  });

  it("despesa recorrente trimestral grava recorrente e periodicidade", async () => {
    const { onSaved } = setup();
    descricao("Contador");
    valor("80000");
    abrirMais();
    fireEvent.click(screen.getByRole("checkbox"));
    escolherRadio("Trimestral");
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(linhasInseridas()[0]).toMatchObject({ recorrente: true, periodicidade: "trimestral" });
  });

  it("receita também oferece recorrência", () => {
    setup({ tipo: "receita" });
    abrirMais();
    expect(screen.getByText("Receita recorrente")).toBeInTheDocument();
  });

  it("vínculo com projeto, categoria e fornecedor vai no payload", async () => {
    const { onSaved } = setup();
    descricao("Plotagem");
    valor("4590");
    escolher("Fornecedor", "forn-1");
    abrirMais();
    escolher("Projeto", "proj-1");
    escolher("Categoria", "cat-1");
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(linhasInseridas()[0]).toMatchObject({
      valor: 45.9,
      fornecedor_id: "forn-1",
      projeto_id: "proj-1",
      categoria_id: "cat-1",
    });
  });
});

describe("LancamentoFormDialog: rateio entre centros de custo", () => {
  function ligarRateio(p1: string, p2: string) {
    abrirMais();
    fireEvent.click(screen.getByRole("button", { name: "OFF" }));
    const selects = Array.from(document.querySelectorAll("select")).filter((s) =>
      Array.from(s.options).some((o) => o.value === "cc-1")
    );
    // [0] = Centro de custo (desabilitado com rateio), [1..] = linhas do rateio
    fireEvent.change(selects[1], { target: { value: "cc-1" } });
    fireEvent.change(selects[2], { target: { value: "cc-2" } });
    const pcts = screen.getAllByPlaceholderText("%");
    fireEvent.change(pcts[0], { target: { value: p1 } });
    fireEvent.change(pcts[1], { target: { value: p2 } });
  }

  it("rateio somando 100% vai junto com as parcelas na mesma chamada (tudo-ou-nada)", async () => {
    const { onSaved } = setup();
    descricao("Topografia");
    valor("200000");
    parcelas("2");
    ligarRateio("60", "40");
    expect(screen.getByText("Soma: 100.00%")).toBeInTheDocument();
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [chamada] = chamadasCriar();
    expect((chamada[1] as { p_linhas: Row[] }).p_linhas).toHaveLength(2);
    expect((chamada[1] as { p_rateios: unknown }).p_rateios).toEqual([
      { centro_custo_id: "cc-1", percentual: 60 },
      { centro_custo_id: "cc-2", percentual: 40 },
    ]);
    // O rateio não é mais gravado em chamadas soltas depois do insert.
    expect(sb.client.rpc.mock.calls.filter((c) => c[0] === "rpc_lancamento_set_rateio")).toHaveLength(0);
  });

  it("rateio que não soma 100% bloqueia ANTES de gravar o lançamento", async () => {
    const { onSaved, onOpenChange } = setup();
    descricao("Topografia");
    valor("200000");
    ligarRateio("60", "30");
    expect(screen.getByText("Soma: 90.00%")).toBeInTheDocument();
    salvar();
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Erro ao salvar", {
        description: "Soma dos percentuais do rateio deve ser 100 (atual: 90)",
      })
    );
    // Antes da correção a despesa era inserida e só depois o rateio falhava:
    // o form ficava aberto e um novo "Salvar" duplicava o lançamento.
    expect(chamadasCriar("despesas")).toHaveLength(0);
    expect(onSaved).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});

describe("LancamentoFormDialog: comprovante lido", () => {
  const anexar = (nome = "recibo.jpg") =>
    fireEvent.change(screen.getByLabelText("Escolher nota, boleto ou comprovante"), {
      target: { files: [new File(["x"], nome, { type: "image/jpeg" })] },
    });
  const lerCom = (c: Record<string, unknown>, nome?: string) => {
    anexar(nome);
    lido = { valor: null, data: null, descricao: null, pago: false, ...c };
    fireEvent.click(screen.getByRole("button", { name: "ler comprovante" }));
  };

  it("preenche os campos e a pessoa ainda salva", async () => {
    setup();
    lerCom({
      valor: 780,
      data: "2026-11-05",
      descricao: "Cimento e areia",
      categoria_id: "cat-1",
      fornecedor_id: "forn-1",
      forma_pagamento: "Boleto",
      nota_fiscal: "88213",
    });
    expect(chamadasCriar()).toHaveLength(0);
    salvar();
    await waitFor(() => expect(linhasInseridas()).toHaveLength(1));
    expect(linhasInseridas()[0]).toMatchObject({
      descricao: "Cimento e areia",
      valor: 780,
      data_vencimento: "2026-11-05",
      categoria_id: "cat-1",
      fornecedor_id: "forn-1",
      forma_pagamento: "Boleto",
      nota_fiscal: "88213",
    });
  });

  it("um lugar só para o arquivo: a leitura aparece depois de anexar e não duplica o anexo", () => {
    setup();
    expect(screen.queryByRole("button", { name: "ler comprovante" })).not.toBeInTheDocument();
    lerCom({ valor: 780, nota_fiscal: "88213", pago: true });
    expect(screen.getAllByText("recibo.jpg")).toHaveLength(1);
    expect(screen.getByLabelText("Tipo de recibo.jpg")).toHaveValue("comprovante");
  });

  it("a leitura acerta o tipo do anexo, mas boleto continua boleto", () => {
    setup();
    lerCom({ nota_fiscal: "88213" }, "IMG_1.jpg");
    expect(screen.getByLabelText("Tipo de IMG_1.jpg")).toHaveValue("nota_fiscal");
    lerCom({ nota_fiscal: "88213" }, "boleto.jpg");
    expect(screen.getByLabelText("Tipo de boleto.jpg")).toHaveValue("boleto");
  });

  it("o que não foi lido não apaga o que a pessoa digitou", () => {
    setup();
    descricao("Material da obra");
    valor("5000");
    lerCom({});
    expect(screen.getByDisplayValue("Material da obra")).toBeInTheDocument();
    expect(valorDoCampo()).toBe("R$ 50,00");
  });

  it("comprovante pago pede a conta antes de gravar", async () => {
    setup();
    lerCom({ valor: 780, descricao: "Cimento", pago: true, forma_pagamento: "PIX" });
    salvar();
    expect(await screen.findByText("Conta obrigatória para lançamentos efetivados")).toBeInTheDocument();
    expect(chamadasCriar()).toHaveLength(0);
  });

  it("compra no crédito fica em aberto, para pagar pela fatura; fornecedor criado ali é usado", async () => {
    setup();
    lerCom({ valor: 90, descricao: "Tinta", pago: true, forma_pagamento: "Cartão de Crédito" });
    fireEvent.click(screen.getByRole("button", { name: "fornecedor criado" }));
    salvar();
    await waitFor(() => expect(linhasInseridas()).toHaveLength(1));
    expect(linhasInseridas()[0]).toMatchObject({ status: "Pendente", fornecedor_id: "forn-1" });
  });

  it("receita e edição não oferecem a leitura", () => {
    setup({ tipo: "receita" });
    anexar();
    expect(screen.getByText("recibo.jpg")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "ler comprovante" })).not.toBeInTheDocument();
  });
});

describe("LancamentoFormDialog: falhas do servidor", () => {
  it("erro no insert mantém o form aberto com os dados e avisa", async () => {
    sb.rpcResultado("rpc_lancamentos_criar", {
      data: null,
      error: { message: "violates check constraint", details: "valor" },
    });
    const { onOpenChange, onSaved } = setup();
    descricao("Aluguel");
    valor("500000");
    salvar();
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Erro ao salvar", { description: "violates check constraint (valor)" })
    );
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText("Ex: Honorários projeto A")).toHaveValue("Aluguel");
    expect(valorDoCampo()).toBe("R$ 5.000,00");
    // botão volta a ficar disponível para nova tentativa
    expect(screen.getByRole("button", { name: "Salvar" })).not.toBeDisabled();
  });

  it("usuário sem empresa: o servidor recusa e o form avisa", async () => {
    sb.rpcResultado("rpc_lancamentos_criar", { data: null, error: { message: "Usuário sem empresa" } });
    const { onSaved } = setup();
    descricao("Aluguel");
    valor("500000");
    salvar();
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Erro ao salvar", { description: "Usuário sem empresa" })
    );
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe("LancamentoFormDialog: duplicata", () => {
  it("possível duplicata pede confirmação antes de gravar; confirmar grava", async () => {
    checkDuplicates.mockResolvedValue([
      {
        id: "dup-1",
        descricao: "Aluguel",
        valor: 5000,
        data_vencimento: "2026-11-09",
        status: "Pendente",
        contraparte_nome: "Imobiliária Exemplo",
        nota_fiscal: null,
        confianca: "media",
        motivo: "Descrição parecida, mesmo valor e vencimento próximo",
      },
    ]);
    const { onSaved } = setup();
    descricao("Aluguel");
    valor("500000");
    salvar();

    expect(await screen.findByText("Salvar possível duplicata?")).toBeInTheDocument();
    expect(screen.getByText("Descrição parecida, mesmo valor e vencimento próximo")).toBeInTheDocument();
    expect(screen.getByText("Você está lançando")).toBeInTheDocument();
    expect(checkDuplicates).toHaveBeenCalledWith(
      expect.objectContaining({ table: "despesas", descricao: "Aluguel", valor: 5000 })
    );
    expect(chamadasCriar("despesas")).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Salvar mesmo assim" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(chamadasCriar("despesas")).toHaveLength(1);
  });

  it("parcelado confere duplicata pelo valor da parcela", async () => {
    setup();
    descricao("Notebook");
    valor("300000");
    parcelas("3");
    salvar();
    await waitFor(() => expect(checkDuplicates).toHaveBeenCalled());
    expect(checkDuplicates.mock.calls[0][0]).toMatchObject({ valor: 1000 });
  });

  it("envia fornecedor e nota fiscal para o motor (sinais mais fortes que a descrição)", async () => {
    setup();
    descricao("Material");
    valor("48000");
    abrirMais();
    escolher("Fornecedor", "forn-1");
    fireEvent.change(screen.getByLabelText("Nº da nota fiscal"), { target: { value: "NF 1234" } });
    salvar();
    await waitFor(() => expect(checkDuplicates).toHaveBeenCalled());
    expect(checkDuplicates.mock.calls[0][0]).toMatchObject({ contraparteId: "forn-1", notaFiscal: "NF 1234" });
  });

  it("mesma nota fiscal aparece como quase certo", async () => {
    checkDuplicates.mockResolvedValue([
      {
        id: "dup-2",
        descricao: "Material de escritório",
        valor: 480,
        data_vencimento: "2026-11-09",
        status: "Pago",
        contraparte_nome: "Papelaria Central",
        nota_fiscal: "NF 1234",
        confianca: "certeza",
        motivo: "Mesma nota fiscal",
      },
    ]);
    setup();
    descricao("Material");
    valor("48000");
    salvar();
    expect(await screen.findByText("Salvar lançamento duplicado?")).toBeInTheDocument();
    expect(screen.getByText("Quase certo")).toBeInTheDocument();
    expect(screen.getByText("Mesma nota fiscal")).toBeInTheDocument();
  });

  it("cancelar a duplicata não grava", async () => {
    checkDuplicates.mockResolvedValue([
      {
        id: "dup-1",
        descricao: "Aluguel",
        valor: 5000,
        data_vencimento: "2026-11-09",
        status: "Pendente",
        contraparte_nome: "Imobiliária Exemplo",
        nota_fiscal: null,
        confianca: "media",
        motivo: "Descrição parecida, mesmo valor e vencimento próximo",
      },
    ]);
    const { onSaved } = setup();
    descricao("Aluguel");
    valor("500000");
    salvar();
    const alerta = await screen.findByRole("alertdialog");
    fireEvent.click(within(alerta).getByRole("button", { name: "Não salvar" }));
    await waitFor(() => expect(screen.queryByText("Salvar possível duplicata?")).not.toBeInTheDocument());
    expect(chamadasCriar("despesas")).toHaveLength(0);
    expect(onSaved).not.toHaveBeenCalled();
  });
});

const lancamentoBase: Lancamento = {
  id: "d-9",
  tipo: "despesa",
  data_vencimento: "2026-10-05",
  data_efetivacao: "2026-10-03",
  data_competencia: "2026-09-30",
  descricao: "Internet",
  valor: 199.9,
  status: "Pago",
  categoria_id: "cat-1",
  categoria_nome: "Honorários",
  projeto_id: null,
  projeto_nome: null,
  centro_custo_id: null,
  conta_id: "conta-1",
  conta_nome: "Itaú PJ",
  contraparte_id: "forn-1",
  contraparte_tipo: "fornecedor",
  contraparte_nome: "Papelaria Central",
  forma_pagamento: "PIX",
  cartao_id: null,
  parcela_numero: null,
  parcela_total: null,
  grupo_parcela: null,
  grupo_tipo: null,
  grupo_status: null,
  grupo_total_original: null,
  tags: null,
  transferencia_par_id: null,
  nota_fiscal: null,
  observacao: null,
  recorrente: true,
  periodicidade: "mensal",
};

describe("LancamentoFormDialog: edição", () => {
  beforeEach(() => {
    sb.resultado("lancamento_rateios.select", { data: [], error: null });
    sb.resultado("despesas.update", { data: null, error: null });
  });

  it("carrega os dados, não oferece parcelas e atualiza preservando a data real de pagamento", async () => {
    const { onSaved } = setup({ lancamento: lancamentoBase });
    expect(screen.getByRole("heading", { name: "Editar Despesa" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Ex: Honorários projeto A")).toHaveValue("Internet");
    expect(valorDoCampo()).toBe("R$ 199,90");
    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();

    valor("24990");
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    // Mudou o valor: confere duplicata sem contar o próprio lançamento (SPEC 199).
    expect(checkDuplicates).toHaveBeenCalledWith(expect.objectContaining({ valor: 249.9, excludeId: "d-9" }));
    const [update] = sb.de("despesas", "update");
    expect(update.args[0]).toMatchObject({
      valor: 249.9,
      status: "Pago",
      data_vencimento: "2026-10-05",
      data_pagamento: "2026-10-03",
      data_competencia: "2026-09-30",
      fornecedor_id: "forn-1",
      conta_id: "conta-1",
      recorrente: true,
      periodicidade: "mensal",
    });
    expect(sb.de("despesas", "eq")[0].args).toEqual(["id", "d-9"]);
    expect(toast.success).toHaveBeenCalledWith("Lançamento atualizado");
  });

  it("lançamento sem a coluna recorrente não sobrescreve a recorrência", async () => {
    const semRecorrencia = { ...lancamentoBase, recorrente: undefined, periodicidade: undefined };
    const { onSaved } = setup({ lancamento: semRecorrencia });
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const payload = sb.de("despesas", "update")[0].args[0] as Row;
    expect(payload).not.toHaveProperty("recorrente");
    expect(payload).not.toHaveProperty("periodicidade");
  });

  it("voltar a despesa vencida para em aberto limpa a data de pagamento e grava Atrasado", async () => {
    const { onSaved } = setup({ lancamento: lancamentoBase });
    escolherRadio("Pendente");
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    // Vencimento 05/10 < hoje (10/11): em aberto e vencido é Atrasado.
    expect(sb.de("despesas", "update")[0].args[0]).toMatchObject({ status: "Atrasado", data_pagamento: null });
  });

  it("lançamento Atrasado carrega como Pendente no select (opção que existe)", () => {
    setup({ lancamento: { ...lancamentoBase, status: "Atrasado", data_efetivacao: null } });
    abrirMais();
    expect(screen.getByRole("radio", { name: "Pendente" })).toBeChecked();
  });

  it("adiar o vencimento de um Atrasado para o futuro volta a Pendente", async () => {
    const atrasado = { ...lancamentoBase, status: "Atrasado", data_efetivacao: null, data_vencimento: "2026-12-20" };
    const { onSaved } = setup({ lancamento: atrasado });
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sb.de("despesas", "update")[0].args[0]).toMatchObject({ status: "Pendente", data_vencimento: "2026-12-20" });
  });

  it("receita Recebido carrega como Recebida e grava de volta como Recebido", async () => {
    sb.resultado("receitas.update", { data: null, error: null });
    const receita: Lancamento = {
      ...lancamentoBase,
      id: "r-9",
      tipo: "receita",
      status: "Recebido",
      contraparte_id: "cli-1",
      contraparte_tipo: "cliente",
    };
    const { onSaved } = setup({ tipo: "receita", lancamento: receita });
    abrirMais();
    expect(screen.getByRole("radio", { name: "Recebida" })).toBeChecked();
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sb.de("receitas", "update")[0].args[0]).toMatchObject({
      status: "Recebido",
      // Data real do recebimento (data_efetivacao), não o vencimento (B3).
      data_recebimento: "2026-10-03",
      cliente_id: "cli-1",
    });
  });

  it("erro do servidor na edição mantém aberto e avisa", async () => {
    sb.resultado("despesas.update", { data: null, error: { message: "permission denied" } });
    const { onOpenChange, onSaved } = setup({ lancamento: lancamentoBase });
    salvar();
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Erro ao salvar", { description: "permission denied" })
    );
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("edição também exige valor > 0", async () => {
    setup({ lancamento: lancamentoBase });
    valor("0");
    salvar();
    expect(await screen.findByText("Valor deve ser maior que zero")).toBeInTheDocument();
    expect(sb.de("despesas", "update")).toHaveLength(0);
  });
  it("receita: dá para tirar o cliente depois de escolher e salvar sem cliente", async () => {
    const { onSaved } = setup({ tipo: "receita" });
    descricao("Rendimento do banco");
    valor("5000");
    escolher("Cliente (pagante)", "cli-1");
    escolher("Cliente (pagante)", "__sem__");
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(linhasInseridas("receitas")[0]).toMatchObject({ cliente_id: null });
  });

  it("despesa: dá para tirar o fornecedor depois de escolher e salvar sem fornecedor", async () => {
    const { onSaved } = setup();
    descricao("Tarifa bancária");
    valor("1500");
    escolher("Fornecedor", "forn-1");
    escolher("Fornecedor", "__sem__");
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(linhasInseridas()[0]).toMatchObject({ fornecedor_id: null });
  });
});

describe("LancamentoFormDialog: abas de tipo e campos essenciais", () => {
  it("em novo, mostra as abas e avisa a troca de tipo", () => {
    const onTipoChange = vi.fn();
    setup({ onTipoChange });
    expect(screen.getByRole("heading", { name: "Novo lançamento" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Despesa" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "Receita" }));
    expect(onTipoChange).toHaveBeenCalledWith("receita");
    fireEvent.click(screen.getByRole("radio", { name: "Transferência" }));
    expect(onTipoChange).toHaveBeenCalledWith("transferencia");
  });

  it("em edição não mostra as abas de tipo", () => {
    setup({ onTipoChange: vi.fn(), lancamento: lancamentoBase });
    expect(screen.queryByRole("radio", { name: "Receita" })).not.toBeInTheDocument();
  });

  it("pagamento fica à vista: forma, conta, situação, data e parcelas sem abrir Mais detalhes", () => {
    setup({ onTipoChange: vi.fn() });
    for (const rotulo of ["Forma de pagamento", "Conta", "Situação", "Vencimento *", "Parcelas"])
      expect(screen.getByText(rotulo)).toBeInTheDocument();
    expect(screen.queryByText("Centro de custo")).not.toBeInTheDocument();
  });

  it("a data tem o nome do que se registra", () => {
    setup();
    fireEvent.click(screen.getByRole("radio", { name: "Pago" }));
    expect(screen.getByText("Data do pagamento *")).toBeInTheDocument();
    fireEvent.change(campoSelect("Forma de pagamento"), { target: { value: "Cartão de Crédito" } });
    expect(screen.getByText("Data da compra *")).toBeInTheDocument();
  });

  it("cartão único já vem escolhido, e trocar de crédito para débito troca o cartão", () => {
    setup();
    fireEvent.change(campoSelect("Forma de pagamento"), { target: { value: "Cartão de Crédito" } });
    expect(campoSelect("Cartão de Crédito")).toHaveValue("cartao-cred");
    expect(screen.getByText(/na fatura de/)).toBeInTheDocument();
    fireEvent.change(campoSelect("Forma de pagamento"), { target: { value: "Cartão de Débito" } });
    expect(campoSelect("Cartão de Débito")).toHaveValue("cartao-deb");
  });

  it("receita no cartão do cliente não perde a conta escolhida, nem ao editar", async () => {
    setup({ tipo: "receita" });
    descricao("Projeto");
    valor("100000");
    fireEvent.change(campoSelect("Conta"), { target: { value: "conta-1" } });
    fireEvent.change(campoSelect("Forma de pagamento"), { target: { value: "Cartão de Crédito" } });
    fireEvent.click(screen.getByRole("radio", { name: "Recebida" }));
    expect(screen.getByText("Data do recebimento *")).toBeInTheDocument();
    salvar();
    await waitFor(() => expect(linhasInseridas("receitas")).toHaveLength(1));
    expect(linhasInseridas("receitas")[0]).toMatchObject({ conta_id: "conta-1", forma_pagamento: "Cartão de Crédito" });
  });

  it("editar receita já salva no cartão mantém a conta", () => {
    setup({
      tipo: "receita",
      lancamento: { ...lancamentoBase, conta_id: "conta-1", cartao_id: null, forma_pagamento: "Cartão de Crédito" },
    });
    expect(campoSelect("Conta")).toHaveValue("conta-1");
    expect(screen.getByText("Vencimento *")).toBeInTheDocument();
  });

  it("parcelas fora do limite mostram o erro ao lado do campo", async () => {
    setup();
    descricao("Teste");
    valor("10000");
    fireEvent.change(screen.getByLabelText("Parcelas"), { target: { value: "0" } });
    fireEvent.submit(screen.getByRole("button", { name: /^Salvar$/ }).closest("form") as HTMLFormElement);
    expect(await screen.findByText("Parcelas deve ser entre 1 e 60")).toBeInTheDocument();
    expect(chamadasCriar()).toHaveLength(0);
  });
});

describe("LancamentoFormDialog: SPEC 199", () => {
  const arquivo = (nome: string, tipo = "application/pdf") => new File(["conteudo"], nome, { type: tipo });
  const escolherArquivos = (...arquivos: File[]) =>
    fireEvent.change(screen.getByLabelText("Escolher nota, boleto ou comprovante"), { target: { files: arquivos } });

  it("anexo sobe depois de salvar, ligado à primeira parcela; a nota vale para o grupo", async () => {
    sb.rpcResultado("get_user_empresa_id", { data: "emp-1", error: null });
    const { onSaved } = setup();
    descricao("Notebook");
    valor("300000");
    parcelas("3");
    escolherArquivos(arquivo("danfe-notebook.pdf"), arquivo("comprovante-pix.pdf"));
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const linhas = sb.de("lancamento_anexos", "insert").map((c) => c.args[0] as Row);
    expect(linhas).toEqual([
      expect.objectContaining({ lancamento_id: "d-1", tipo: "nota_fiscal", grupo_parcela: expect.any(String) }),
      expect.objectContaining({ lancamento_id: "d-1", tipo: "comprovante", grupo_parcela: null }),
    ]);
    expect(linhas[0].caminho).toMatch(/^emp-1\/d-1\/.+\.pdf$/);
  });

  it("anexo que falha não derruba o lançamento: avisa qual foi e limpa o arquivo solto", async () => {
    sb.rpcResultado("get_user_empresa_id", { data: "emp-1", error: null });
    sb.resultado("lancamento_anexos.insert", { data: null, error: { message: "x" } });
    const { onSaved } = setup();
    descricao("Notebook");
    valor("300000");
    escolherArquivos(arquivo("nota.pdf"));
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(toast.error).toHaveBeenCalledWith(
      "Um anexo não subiu",
      expect.objectContaining({ description: expect.stringContaining("nota.pdf") })
    );
    expect(sb.client.storage.from().remove).toHaveBeenCalledTimes(1);
  });

  it("arquivo que não é foto nem PDF é recusado na hora", () => {
    setup();
    escolherArquivos(arquivo("planilha.xlsx", "application/vnd.ms-excel"));
    expect(toast.error).toHaveBeenCalledWith("Arquivo não aceito", expect.anything());
    expect(screen.queryByText("planilha.xlsx")).not.toBeInTheDocument();
  });

  it("compra no crédito diz em qual fatura entra e não oferece marcar como paga", () => {
    setup(); // hoje é 10/11, dia em que o cartão fecha: vai para a próxima
    escolher("Forma de pagamento", "Cartão de Crédito");
    escolher("Cartão de Crédito", "cartao-cred");
    expect(screen.getByText(/na fatura de dezembro, que vence em 20\/12/)).toBeInTheDocument();
    expect(screen.getByText(/Data da compra/)).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Pago" })).not.toBeInTheDocument();
  });

  it("recorrente cria as próximas ao salvar; parcelado não repete por cima", async () => {
    const { onSaved } = setup();
    descricao("Aluguel");
    valor("200000");
    abrirMais();
    fireEvent.click(screen.getByRole("checkbox"));
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sb.client.rpc.mock.calls.map((c) => c[0])).toContain("rpc_gerar_despesas_recorrentes");
    parcelas("2");
    expect(screen.queryByText("Despesa recorrente")).not.toBeInTheDocument();
  });

  it("editar só a descrição não confere duplicata; mudar o valor confere", async () => {
    const { onSaved } = setup({ lancamento: { ...lancamentoBase, recorrente: false } });
    descricao("Internet fibra");
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(checkDuplicates).not.toHaveBeenCalled();
  });
});

describe("LancamentoFormDialog: maquininha (SPEC 212)", () => {
  const maq = (p: Partial<Maquininha> = {}): Maquininha => ({
    id: "maq-1",
    nome: "Do escritório",
    conta_id: "conta-2",
    taxa_debito: 1.5,
    dias_debito: 1,
    taxas_credito: { "1": 3.5, "2": 4.9 },
    dias_credito: 30,
    recebimento: "mes_a_mes",
    ...p,
  });
  const comMaquininhas = (...m: Maquininha[]) => {
    aux.maquininhas = m;
  };
  const forma = (v: string) => fireEvent.change(campoSelect("Forma de pagamento"), { target: { value: v } });
  const texto = () => document.body.textContent!.replace(/\s/g, " ");
  afterEach(() => comMaquininhas());

  it("uma só: já vem escolhida, com a conta dela e quanto sobra; recebida só depois do depósito", async () => {
    comMaquininhas(maq());
    setup({ tipo: "receita" });
    descricao("Projeto");
    valor("100000");
    fireEvent.click(screen.getByRole("radio", { name: "Recebida" }));
    forma("Cartão de Crédito");
    expect(campoSelect("Maquininha")).toHaveValue("maq-1");
    expect(campoSelect("Conta")).toHaveValue("conta-2");
    expect(screen.getByText("Data da venda *")).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Recebida" })).not.toBeInTheDocument();
    expect(texto()).toContain("Cliente paga R$ 1.000,00, taxa de R$ 35,00, você recebe R$ 965,00 em 10/12.");
    salvar();
    await waitFor(() => expect(linhasInseridas("receitas")).toHaveLength(1));
    expect(linhasInseridas("receitas")[0]).toMatchObject({
      valor: 1000,
      data_vencimento: "2026-12-10",
      data_competencia: "2026-11-10",
      data_recebimento: null,
      status: "Pendente",
      conta_id: "conta-2",
      maquininha_id: "maq-1",
      maquininha_parcelas: 1,
      maquininha_taxa_pct: 3.5,
    });
  });

  it("mês a mês divide em depósitos; de uma vez vira um lançamento só com a taxa das parcelas", async () => {
    comMaquininhas(maq(), maq({ id: "maq-2", nome: "Do showroom", recebimento: "de_uma_vez" }));
    setup({ tipo: "receita" });
    descricao("Projeto");
    valor("100000");
    forma("Cartão de Crédito");
    expect(screen.queryByText(/você recebe/)).not.toBeInTheDocument();
    fireEvent.change(campoSelect("Maquininha"), { target: { value: "maq-1" } });
    fireEvent.change(screen.getByLabelText("Parcelas do cliente"), { target: { value: "2" } });
    expect(texto()).toContain("em 2 depósitos, de 10/12 a 09/01.");
    fireEvent.change(campoSelect("Maquininha"), { target: { value: "maq-2" } });
    expect(texto()).toContain("Cliente paga R$ 1.000,00 em 2x, taxa de R$ 49,00, você recebe R$ 951,00 em 10/12.");
    fireEvent.change(campoSelect("Maquininha"), { target: { value: "maq-1" } });
    salvar();
    await waitFor(() => expect(linhasInseridas("receitas")).toHaveLength(2));
    expect(linhasInseridas("receitas")[1]).toMatchObject({
      descricao: "Projeto (2/2)",
      valor: 500,
      data_vencimento: "2027-01-09",
      parcela_numero: 2,
      maquininha_parcelas: 2,
      maquininha_taxa_pct: 4.9,
    });
  });

  it("voltar para Pix tira a maquininha", async () => {
    comMaquininhas(maq());
    setup({ tipo: "receita" });
    descricao("Projeto");
    valor("100000");
    forma("Cartão de Crédito");
    forma("PIX");
    expect(screen.queryByText("Maquininha")).not.toBeInTheDocument();
    salvar();
    await waitFor(() => expect(linhasInseridas("receitas")).toHaveLength(1));
    expect(linhasInseridas("receitas")[0]).toMatchObject({ data_vencimento: "2026-11-10" });
    expect(linhasInseridas("receitas")[0]).not.toHaveProperty("maquininha_id");
  });

  it("sem maquininha cadastrada, diz onde cadastrar", () => {
    setup({ tipo: "receita" });
    forma("Cartão de Crédito");
    expect(screen.getByText(/Cadastre a maquininha em Carteira/)).toBeInTheDocument();
  });

  const venda = {
    ...lancamentoBase,
    tipo: "receita" as const,
    valor: 1000,
    cartao_id: null,
    conta_id: "conta-1",
    forma_pagamento: "Cartão de Crédito",
    maquininha_id: "maq-1",
    maquininha_nome: "Do escritório",
    maquininha_parcelas: 1,
    maquininha_taxa_pct: 2.99,
  };
  const atualizado = () =>
    sb.chamadas.find((c) => c.tabela === "receitas" && c.op === "update" && c.metodo === "update")?.args[0];

  it("editar outra coisa mantém a taxa do dia da venda; mudar as parcelas busca a de agora", async () => {
    comMaquininhas(maq());
    const { onSaved } = setup({ tipo: "receita", lancamento: venda });
    expect(texto()).toContain("taxa de R$ 29,90");
    fireEvent.change(screen.getByLabelText("Parcelas do cliente"), { target: { value: "2" } });
    expect(texto()).toContain("taxa de R$ 49,00");
    fireEvent.change(screen.getByLabelText("Parcelas do cliente"), { target: { value: "1" } });
    descricao("Outro nome");
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(atualizado()).toMatchObject({ maquininha_id: "maq-1", maquininha_parcelas: 1, maquininha_taxa_pct: 2.99 });
  });

  it("maquininha excluída continua na venda antiga", async () => {
    const { onSaved } = setup({ tipo: "receita", lancamento: venda });
    expect(campoSelect("Maquininha")).toHaveValue("maq-1");
    descricao("Outro nome");
    salvar();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(atualizado()).toMatchObject({ maquininha_id: "maq-1", maquininha_taxa_pct: 2.99 });
  });
});
