import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// A ponte entrega ao formulário da tela o que o agente preencheu e devolve o registro criado.
// Campos, validação e gravação são de cada diálogo, que tem o próprio teste.

type Props = Record<string, unknown>;
const { falso, recebido, tabelas } = vi.hoisted(() => {
  const recebido: { props: Record<string, unknown> } = { props: {} };
  return {
    recebido,
    tabelas: {} as Record<string, { data?: unknown; error?: unknown }>,
    falso: (nome: string, salvar: string, criado: unknown = "novo-1") =>
      function Falso(p: Record<string, unknown>) {
        recebido.props = p;
        const fechar = () =>
          p.onOpenChange ? (p.onOpenChange as (a: boolean) => void)(false) : (p.fechar as () => void)();
        return (
          <div>
            <h2>{nome}</h2>
            <button onClick={() => (p[salvar] as (c?: unknown) => void)(criado)}>Salvar</button>
            <button onClick={() => (p[salvar] as (c?: unknown) => void)()}>Salvar sem id</button>
            <button onClick={fechar}>Fechar</button>
            <button onClick={() => (p.onOpenChange as (a: boolean) => void)?.(true)}>Reabrir</button>
          </div>
        );
      },
  };
});

vi.mock("@/pages/clientes/ClienteFormDialog", () => ({ ClienteFormDialog: falso("cliente", "onSaved") }));
vi.mock("@/pages/fornecedores/FornecedorFormDialog", () => ({ FornecedorFormDialog: falso("fornecedor", "onSalvo") }));
vi.mock("@/pages/pessoas/components/PessoaFormDialog", () => ({ PessoaFormDialog: falso("pessoa", "onSaved") }));
vi.mock("@/pages/leads/components/NovoLeadDialog", () => ({ NovoLeadDialog: falso("lead", "onCriado") }));
vi.mock("@/pages/projetos/components/ProjetoFormDialog", () => ({ ProjetoFormDialog: falso("projeto", "onSaved") }));
vi.mock("@/pages/financeiro/components/LancamentoFormDialog", () => ({
  LancamentoFormDialog: falso("lancamento", "onSaved", { id: "novo-1", grupoParcela: "grupo-1" }),
}));
vi.mock("@/pages/financeiro/components/ContaFormDialog", () => ({ ContaFormDialog: falso("conta", "aoCriar") }));
vi.mock("@/pages/financeiro/components/CartaoFormDialog", () => ({ CartaoFormDialog: falso("cartao", "aoCriar") }));
vi.mock("@/components/AditivoProjetoDialogs", () => ({ NovoAditivoProjeto: falso("aditivo", "criado") }));
vi.mock("@/pages/financeiro/hooks/useCarteiraForm", () => ({
  useCarteiraForm: ({ conta, cartao, aoFechar, aoCriar }: Props) => {
    const props = { inicial: conta ?? cartao, aoCriar, onOpenChange: (a: boolean) => !a && (aoFechar as () => void)() };
    return { conta: { props }, cartao: { props } };
  },
}));
vi.mock("@/pages/financeiro/hooks/useFinanceAuxData", () => ({
  useFinanceAuxData: () => ({ contas: [{ id: "c1", nome: "Banco Teste" }] }),
}));
vi.mock("@/hooks/useClientes", () => ({ useClientes: () => ({ clientes: [{ id: "cli-1", nome: "Cliente Teste" }] }) }));
vi.mock("@/hooks/useTemplates", () => ({ useTemplates: () => ({ data: undefined }) }));
vi.mock("@/hooks/useFluxosDisciplinas", () => ({ useFluxosDisciplinas: () => ({ data: undefined }) }));
const auth = vi.hoisted(() => ({ atual: {} as Record<string, unknown> }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth.atual }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (tabela: string) => {
      const resposta = Promise.resolve({ data: null, error: null, ...tabelas[tabela] });
      const consulta = Object.assign(resposta, {
        select: () => consulta,
        is: () => consulta,
        order: () => consulta,
        range: () => consulta,
      });
      return consulta;
    },
  },
}));

import { FormularioDoApp, prepararFormulario, type Preenchido } from "./FormulariosDoApp";
import { nomesDosProjetos } from "./nomesDosProjetos";

const onFechar = vi.fn();
const onCriado = vi.fn();
function montar(preenchido: Preenchido, extra: Partial<Parameters<typeof FormularioDoApp>[0]> = {}) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidar = vi.spyOn(cliente, "invalidateQueries");
  const arvore = (p: Preenchido) => (
    <QueryClientProvider client={cliente}>
      <FormularioDoApp preenchido={p} onFechar={onFechar} onCriado={onCriado} {...extra} />
    </QueryClientProvider>
  );
  const tela = render(arvore(preenchido));
  return { invalidar, trocar: (p: Preenchido) => tela.rerender(arvore(p)) };
}
const clicar = (nome: string) => fireEvent.click(screen.getByRole("button", { name: nome }));

beforeEach(() => {
  vi.clearAllMocks();
  // O jsdom não tem rolagem, e a lista do Select rola até a opção.
  Element.prototype.scrollIntoView = vi.fn();
  for (const t of Object.keys(tabelas)) delete tabelas[t];
  auth.atual = { user: { email: "dev@local.test" }, profile: { role: "admin", first_name: "Dev", last_name: "Teste" } };
});

describe("FormularioDoApp", () => {
  it.each<[string, Preenchido]>([
    ["cliente", { entidade: "cliente", inicial: { nome: "Casa Lima" } }],
    ["fornecedor", { entidade: "fornecedor", inicial: { nome: "Papelaria Central" } }],
    ["pessoa", { entidade: "pessoa", inicial: { primeiro_nome: "Ana" } }],
    ["lead", { entidade: "lead", inicial: { nome: "Lead Teste" } }],
    ["conta", { entidade: "conta", inicial: { nome: "Conta Teste" } }],
    ["cartao", { entidade: "cartao", inicial: { nome: "Cartão Teste" } }],
    ["projeto", { entidade: "projeto", inicial: { nome: "Projeto Teste" } }],
  ])("%s abre preenchido, devolve o id e fecha", async (titulo, preenchido) => {
    const { invalidar } = montar(preenchido);
    await screen.findByRole("heading", { name: titulo });
    expect(recebido.props.inicial).toEqual(preenchido.inicial);

    clicar("Salvar");
    expect(onCriado).toHaveBeenCalledWith("novo-1", undefined);
    expect(invalidar).toHaveBeenCalled();

    clicar("Reabrir");
    expect(onFechar).not.toHaveBeenCalled();
    clicar("Fechar");
    expect(onFechar).toHaveBeenCalledTimes(1);
  });

  it.each(["receita", "despesa"] as const)("%s leva o anexo e devolve o grupo das parcelas", async (entidade) => {
    const anexos = [{ file: new File(["x"], "nota.pdf"), tipo: "comprovante" }] as never;
    montar({ entidade, inicial: { descricao: "Plotagem" } }, { anexos });
    await screen.findByRole("heading", { name: "lancamento" });
    expect(recebido.props).toMatchObject({
      tipo: entidade,
      inicial: { descricao: "Plotagem" },
      anexosIniciais: anexos,
    });
    clicar("Salvar");
    expect(onCriado).toHaveBeenCalledWith("novo-1", "grupo-1");
  });

  it("sem id de volta, atualiza as listas mas não marca o card como criado", async () => {
    const { invalidar } = montar({ entidade: "cliente", inicial: { nome: "Casa Lima" } });
    await screen.findByRole("heading", { name: "cliente" });
    clicar("Salvar sem id");
    expect(invalidar).toHaveBeenCalled();
    expect(onCriado).not.toHaveBeenCalled();
  });

  it("não troca o preenchido com o formulário aberto", async () => {
    const { trocar } = montar({ entidade: "cliente", inicial: { nome: "Casa Lima" } });
    await screen.findByRole("heading", { name: "cliente" });
    trocar({ entidade: "cliente", inicial: { nome: "Outro" } });
    expect(recebido.props.inicial).toEqual({ nome: "Casa Lima" });
  });
});

describe("listas que cada formulário recebe", () => {
  it("fornecedor junta as categorias que a empresa já usa", async () => {
    tabelas.fornecedor_categorias = { data: [{ nome: "Sondagem especial" }] };
    tabelas.fornecedores = { data: [{ categorias: ["Maquete física"] }, { categorias: null }] };
    montar({ entidade: "fornecedor", inicial: {} });
    await screen.findByRole("heading", { name: "fornecedor" });
    await waitFor(() =>
      expect(recebido.props.categoriasConhecidas).toEqual(
        expect.arrayContaining(["Sondagem especial", "Maquete física"])
      )
    );
  });

  it.each([
    ["admin", true],
    ["owner", true],
    ["user", false],
    [undefined, false],
  ])("pessoa: papel %s pode convidar = %s", async (role, esperado) => {
    auth.atual = { profile: role ? { role } : null };
    montar({ entidade: "pessoa", inicial: {} });
    await screen.findByRole("heading", { name: "pessoa" });
    expect(recebido.props.podeConvidar).toBe(esperado);
  });

  it("projeto recebe clientes, pessoas, disciplinas e quem está criando", async () => {
    tabelas.disciplinas = { data: [{ id: "d1", nome: "Estrutural" }] };
    tabelas.pessoas = { data: [{ id: "p1", nome: "Ana Teste" }] };
    montar({ entidade: "projeto", inicial: {} });
    await screen.findByRole("heading", { name: "projeto" });
    await waitFor(() => expect(recebido.props.disciplinas).toEqual([{ id: "d1", nome: "Estrutural" }]));
    expect(recebido.props).toMatchObject({
      pessoas: [{ id: "p1", nome: "Ana Teste" }],
      clientes: [{ id: "cli-1" }],
      currentUser: { name: "Dev Teste", email: "dev@local.test" },
    });
  });

  it.each(["disciplinas", "pessoas"])("projeto abre mesmo se a lista de %s falhar", async (tabela) => {
    tabelas[tabela] = { error: new Error("fora do ar") };
    auth.atual = { user: null, profile: tabela === "pessoas" ? { first_name: "", last_name: "" } : null };
    montar({ entidade: "projeto", inicial: {} });
    await screen.findByRole("heading", { name: "projeto" });
    expect(recebido.props).toMatchObject({ disciplinas: [], pessoas: [] });
    expect(recebido.props.currentUser).toEqual(tabela === "pessoas" ? { name: "Usuário", email: "" } : null);
  });

  it("cartão recebe as contas para escolher a de pagamento", async () => {
    montar({ entidade: "cartao", inicial: {} });
    await screen.findByRole("heading", { name: "cartao" });
    expect(recebido.props.contas).toEqual([{ id: "c1", nome: "Banco Teste" }]);
  });
});

describe("aditivo", () => {
  it("com o projeto conhecido, abre direto no formulário", async () => {
    montar({ entidade: "aditivo", inicial: { projetoId: "p9", descricao: "Subsolo", motivo: "Pedido", valor: 5000 } });
    await screen.findByRole("heading", { name: "aditivo" });
    expect(recebido.props).toMatchObject({
      projetoId: "p9",
      origem: { descricao: "Subsolo", motivo: "Pedido" },
      valorInicial: 5000,
    });
    clicar("Salvar");
    expect(onCriado).toHaveBeenCalledWith("novo-1", undefined);
  });

  it("sem projeto, pergunta em qual antes de abrir", async () => {
    tabelas.projetos = { data: [{ id: "p1", nome: "Casa Lima" }] };
    montar({ entidade: "aditivo", inicial: { descricao: "Subsolo" } });
    const continuar = await screen.findByRole("button", { name: "Continuar" });
    expect(continuar).toBeDisabled();
    const campo = screen.getByRole("combobox", { name: "Projeto" });
    await waitFor(() => expect(campo).toHaveTextContent("Selecione o projeto"));
    fireEvent.keyDown(campo, { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "Casa Lima" }));
    fireEvent.click(await screen.findByRole("button", { name: "Continuar" }));
    await screen.findByRole("heading", { name: "aditivo" });
    expect(recebido.props.projetoId).toBe("p1");
  });

  it("cancelar a escolha do projeto fecha sem criar", async () => {
    tabelas.projetos = { error: new Error("fora do ar") };
    montar({ entidade: "aditivo", inicial: {} });
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar" }));
    expect(onFechar).toHaveBeenCalled();
    expect(onCriado).not.toHaveBeenCalled();
  });
});

it("baixar antes do toque aceita toda entidade", () => {
  for (const e of ["cliente", "receita", "despesa", "conta", "cartao", "aditivo"] as const)
    expect(() => prepararFormulario(e)).not.toThrow();
});

it("nomes dos projetos já cadastrados, para achar os repetidos", async () => {
  tabelas.projetos = { data: [{ nome: "Casa Lima" }, { nome: "Clínica Vida" }] };
  await expect(nomesDosProjetos()).resolves.toEqual(["Casa Lima", "Clínica Vida"]);
});
