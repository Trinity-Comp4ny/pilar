import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import CompanySetup from "./CompanySetup";
import type { ChainQuery, ChainResult } from "@/test/supabaseChain";

const h = vi.hoisted(() => ({
  resolve: vi.fn<(q: ChainQuery) => ChainResult>(),
  calls: [] as ChainQuery[],
  invoke: vi.fn(),
  refreshProfile: vi.fn(),
  profile: null as Record<string, unknown> | null,
  user: { id: "u1", email: "dono@alfaeng.com.br" } as Record<string, unknown> | null,
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  toastWarning: vi.fn(),
  rpc: vi.fn(),
  upload: vi.fn(),
  track: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", async () => {
  const { createSupabaseFrom } = await import("@/test/supabaseChain");
  const chain = createSupabaseFrom((q) => h.resolve(q));
  h.calls = chain.calls;
  return {
    supabase: {
      from: chain.from,
      functions: { invoke: h.invoke },
      rpc: h.rpc,
      storage: {
        from: () => ({ upload: h.upload, getPublicUrl: (p: string) => ({ data: { publicUrl: `https://cdn/${p}` } }) }),
      },
    },
  };
});
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ profile: h.profile, user: h.user, refreshProfile: h.refreshProfile }),
}));
vi.mock("sonner", () => ({ toast: { error: h.toastError, success: h.toastSuccess, warning: h.toastWarning } }));
vi.mock("@/hooks/usePageTitle", () => ({ usePageTitle: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ analytics: { track: h.track } }));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const CNPJ_VALIDO = "11222333000181";

function Destino() {
  const { pathname, search } = useLocation();
  return <div data-testid="destino">{pathname + search}</div>;
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/company-setup"]}>
      <Routes>
        <Route path="/company-setup" element={<CompanySetup />} />
        <Route path="/inicio" element={<div data-testid="inicio" />} />
        <Route path="*" element={<Destino />} />
      </Routes>
    </MemoryRouter>
  );
}

const cnpj = () => screen.getByPlaceholderText("00.000.000/0000-00");
const continuar = () => screen.getByRole("button", { name: /Continuar|Salvando/ });
const pular = () => botao("Pular");
const escolher = async (user: Usuario, papel: "radio" | "button", nome: string) =>
  user.click(await screen.findByRole(papel, { name: nome }));
const previa = () => screen.getByRole("img", { name: /Prévia da sua Pilar/ });
const insercoesDeFluxo = () => h.calls.filter((c) => c.table === "fluxos_disciplinas" && c.op === "insert");
const botao = (nome: RegExp | string) => screen.getByRole("button", { name: nome });
const rascunhos = () => h.calls.filter((c) => c.table === "onboarding_respostas" && c.op === "upsert");
const updates = () => h.calls.filter((c) => c.table === "empresas" && c.op === "update");

/** Banco vazio: só o projeto criado devolve id. */
const padrao = (q: ChainQuery): ChainResult =>
  q.table === "projetos" && q.op === "insert" ? { data: { id: "ex1" } } : { error: null };

type Usuario = ReturnType<typeof userEvent.setup>;

/** Confirma o escritório e cai na primeira tela do onboarding inteligente. */
async function irParaWizard(user: Usuario) {
  await user.click(continuar());
  expect(await screen.findByRole("heading", { name: "Oi, Ana. O que o seu negócio faz?" })).toBeInTheDocument();
}

vi.setConfig({ testTimeout: 15000 });

beforeEach(() => {
  vi.clearAllMocks();
  h.calls.length = 0;
  h.profile = { empresa_id: "e1", first_name: "Ana", empresas: { nome: "Escritório Seed", cnpj: "" } };
  h.user = { id: "u1", email: "dono@alfaeng.com.br" };
  h.refreshProfile.mockResolvedValue(undefined);
  h.invoke.mockResolvedValue({ data: { success: true }, error: null });
  h.resolve.mockImplementation((q) => padrao(q));
  h.upload.mockResolvedValue({ error: null });
  h.rpc.mockResolvedValue({ error: null });
});

describe("CompanySetup · Confirme seu escritório (etapa 3)", () => {
  it("pré-preenche o que o ultra-admin anotou na criação", () => {
    h.profile = {
      empresa_id: "e1",
      empresas: { nome: "Alfa", cnpj: CNPJ_VALIDO, site: "alfa.com.br", porte: "6-15", disciplinas: ["estrutural"] },
    };
    renderPage();
    expect(screen.getByDisplayValue("Alfa")).toBeInTheDocument();
    expect(cnpj()).toHaveValue("11.222.333/0001-81");
    expect(screen.getByDisplayValue("alfa.com.br")).toBeInTheDocument();
    // SPEC 194: o tamanho da equipe virou pergunta do onboarding.
    expect(screen.queryByRole("radio", { name: /6 a 15/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Disciplinas do escritório")).not.toBeInTheDocument();
    expect(screen.getByText("Etapa 3 de 4")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voltar" })).toHaveAttribute("href", "/profile-setup");
  });

  it("aplica máscara de CNPJ enquanto digita", async () => {
    renderPage();
    await userEvent.setup().type(cnpj(), CNPJ_VALIDO);
    expect(cnpj()).toHaveValue("11.222.333/0001-81");
  });

  it("CNPJ com dígito verificador errado é recusado", async () => {
    renderPage();
    const user = userEvent.setup();
    await user.type(cnpj(), "11222333000182");
    await user.click(continuar());
    expect(await screen.findByText("CNPJ inválido")).toBeInTheDocument();
    expect(updates()).toHaveLength(0);
  });

  it("sem nome do escritório não avança", async () => {
    h.profile = { empresa_id: "e1", empresas: { nome: "", cnpj: "" } };
    renderPage();
    await userEvent.setup().click(continuar());
    expect(await screen.findByText("Nome é obrigatório")).toBeInTheDocument();
    expect(updates()).toHaveLength(0);
  });

  it("não sugere site nem oferece disciplinas, e grava o perfil sem concluir o onboarding", async () => {
    renderPage();
    const user = userEvent.setup();
    expect(screen.queryByRole("button", { name: /^Usar / })).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText("meusite.com.br")).toHaveValue("");
    await irParaWizard(user);
    expect(updates()[0]?.payload).toEqual({
      nome: "Escritório Seed",
      cnpj: null,
      site: null,
      email: null,
    });
    expect(updates()[0]?.filters).toContainEqual(["eq", "id", "e1"]);
  });

  it("grava o e-mail do escritório e recusa um inválido", async () => {
    renderPage();
    const user = userEvent.setup();
    const email = screen.getByLabelText("E-mail do escritório");
    await user.type(email, "contato@");
    await user.click(continuar());
    expect(await screen.findByText("E-mail inválido")).toBeInTheDocument();
    expect(updates()).toHaveLength(0);
    await user.type(email, "alfa.com.br");
    await irParaWizard(user);
    expect(updates()[0]?.payload).toMatchObject({ email: "contato@alfa.com.br" });
  });

  it("logo sobe na hora, na pasta da empresa, e aparece na tela", async () => {
    renderPage();
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText("Enviar logo"), new File(["x"], "marca.png", { type: "image/png" }));
    expect(await screen.findByRole("img", { name: "Logo do escritório" })).toBeInTheDocument();
    expect(h.upload.mock.calls[0][0]).toMatch(/^e1\/logo-\d+\.png$/);
    expect(updates()[0]?.payload).toEqual({ logo_url: expect.stringMatching(/^https:\/\/cdn\/e1\/logo-/) });
    expect(screen.getByRole("button", { name: "Trocar logo" })).toBeInTheDocument();
  });

  it("logo que falha avisa e não impede de seguir", async () => {
    h.upload.mockResolvedValue({ error: new Error("rede") });
    renderPage();
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText("Enviar logo"), new File(["x"], "marca.png", { type: "image/png" }));
    await waitFor(() => expect(h.toastError).toHaveBeenCalledWith("Não foi possível enviar o logo", expect.anything()));
    await irParaWizard(user);
  });

  it("e-mail pessoal não gera sugestão de site", () => {
    h.user = { id: "u1", email: "dono@gmail.com" };
    renderPage();
    expect(screen.queryByRole("button", { name: /Usar / })).not.toBeInTheDocument();
  });

  it("RLS negando mostra mensagem segura e fica na etapa", async () => {
    h.resolve.mockImplementation(() => ({
      error: { message: 'new row violates row-level security policy for table "empresas"' },
    }));
    renderPage();
    await userEvent.setup().click(continuar());
    await waitFor(() =>
      expect(h.toastError).toHaveBeenCalledWith("Erro ao salvar", {
        description: "Você não tem permissão para realizar esta ação.",
      })
    );
    expect(screen.queryByRole("heading", { name: /Oi, Ana/ })).not.toBeInTheDocument();
  });

  it("usuário sem empresa vinculada recebe erro e não grava nada", async () => {
    h.profile = { empresa_id: null, empresas: { nome: "Seed" } };
    renderPage();
    await userEvent.setup().click(continuar());
    await waitFor(() => expect(h.toastError).toHaveBeenCalledWith("Empresa não encontrada"));
    expect(updates()).toHaveLength(0);
  });
});

describe("CompanySetup · consulta do CNPJ na Receita (SPEC 149)", () => {
  const RECEITA = {
    status: "ok",
    razao_social: "ALFA ENGENHARIA LTDA",
    situacao_cadastral: "ATIVA",
    nome_fantasia: "ALFA",
    endereco: { logradouro: "RUA DAS FLORES, 100 - CENTRO", cidade: "BAURU", uf: "SP", cep: "17010000" },
  };

  beforeEach(() => {
    h.invoke.mockImplementation((fn: string, opts: { body: Record<string, unknown> }) =>
      Promise.resolve(
        fn === "verificar-documento" && opts.body.apenas_consultar
          ? { data: RECEITA, error: null }
          : { data: { success: true }, error: null }
      )
    );
  });

  it("CNPJ válido mostra razão social, situação e cidade da Receita", async () => {
    renderPage();
    await userEvent.setup().type(cnpj(), CNPJ_VALIDO);
    expect(await screen.findByText("ALFA ENGENHARIA LTDA")).toBeInTheDocument();
    expect(screen.getByText(/Situação ativa · ALFA · BAURU\/SP/)).toBeInTheDocument();
    expect(h.invoke).toHaveBeenCalledWith("verificar-documento", {
      body: { documento: CNPJ_VALIDO, apenas_consultar: true },
    });
  });

  it("CNPJ incompleto ou inválido não consulta", async () => {
    renderPage();
    await userEvent.setup().type(cnpj(), "11222333000182");
    await new Promise((r) => setTimeout(r, 500));
    expect(h.invoke).not.toHaveBeenCalled();
  });

  it("Receita fora do ar avisa sem travar", async () => {
    h.invoke.mockResolvedValue({ data: { status: "indisponivel" }, error: null });
    renderPage();
    await userEvent.setup().type(cnpj(), CNPJ_VALIDO);
    expect(await screen.findByText(/A Receita não respondeu agora/)).toBeInTheDocument();
  });

  it("ao continuar, preenche o endereço vazio e registra o CNPJ como verificado", async () => {
    renderPage();
    const user = userEvent.setup();
    await user.type(cnpj(), CNPJ_VALIDO);
    await screen.findByText("ALFA ENGENHARIA LTDA");
    await irParaWizard(user);
    expect(updates()[0]?.payload).toMatchObject({
      endereco: "RUA DAS FLORES, 100 - CENTRO",
      cidade: "BAURU",
      estado: "SP",
      cep: "17010000",
    });
    expect(h.invoke).toHaveBeenCalledWith("verificar-documento", { body: { documento: CNPJ_VALIDO } });
  });

  it("não sobrescreve endereço que o escritório já tem", async () => {
    h.profile = { empresa_id: "e1", first_name: "Ana", empresas: { nome: "Alfa", cidade: "Marília", estado: "SP" } };
    renderPage();
    const user = userEvent.setup();
    await user.type(cnpj(), CNPJ_VALIDO);
    await screen.findByText("ALFA ENGENHARIA LTDA");
    await irParaWizard(user);
    expect(updates()[0]?.payload).not.toHaveProperty("cidade");
    expect(updates()[0]?.payload).not.toHaveProperty("estado");
    expect(updates()[0]?.payload).toMatchObject({ endereco: "RUA DAS FLORES, 100 - CENTRO", cep: "17010000" });
  });
});

describe("CompanySetup · perguntas que montam o app (etapa 4, SPEC 194)", () => {
  it("depois do escritório vem a primeira pergunta, com a barra na etapa 4 de 4", async () => {
    renderPage();
    await irParaWizard(userEvent.setup());
    expect(screen.getByText("Etapa 4 de 4")).toBeInTheDocument();
    expect(screen.getByText("Pergunta 1 de 6")).toBeInTheDocument();
    expect(h.refreshProfile).not.toHaveBeenCalled();
  });

  it("escritório de projeto: cada resposta muda a prévia e o que ela mostra é o que fica gravado", async () => {
    renderPage();
    const user = userEvent.setup();
    await irParaWizard(user);
    expect(previa()).toHaveAccessibleName(/Menu: Início, Gestão, Projetos, Obras\./);

    await escolher(user, "radio", "Escritório de projeto");
    expect(previa()).toHaveAccessibleName(/Menu: Início, Gestão, Projetos\./);
    await user.click(continuar());

    await escolher(user, "button", "Arquitetura");
    await escolher(user, "button", "Estrutural");
    expect(previa()).toHaveAccessibleName(
      /Primeiro fluxo: Arquitetura, Estrutural\. Cerca de 68 dias úteis\. Um projeto de exemplo/
    );
    await user.click(continuar());

    await escolher(user, "radio", "Coordenação de projetos");
    await user.click(continuar());

    // Sem Obras no menu, a dor de obra não é oferecida.
    expect(await screen.findByRole("heading", { name: "O que mais pesa hoje?" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Controle de obra/ })).not.toBeInTheDocument();
    await escolher(user, "button", "Estouro de prazo e de cronograma");
    expect(previa()).toHaveAccessibleName(
      /No Início, em Empresa: Projetos em números, Carga da equipe, Vence nos próximos 15 dias, Entregamos no prazo\?/
    );
    await user.click(continuar());

    await escolher(user, "radio", "6 a 15");
    await user.click(continuar());

    await escolher(user, "radio", "Abrir um projeto");
    await user.click(continuar());

    expect(await screen.findByRole("heading", { name: "Sua Pilar está pronta, Ana" })).toBeInTheDocument();
    // Projeto precisa de cliente: o único próximo passo é o pré-requisito.
    await user.click(botao(/Cadastre um cliente/));
    expect(await screen.findByTestId("destino")).toHaveTextContent("/clientes");

    expect(h.rpc).toHaveBeenCalledWith(
      "set_modulos_ocultos",
      expect.objectContaining({ p_alvo: "empresa", p_modulos: ["obras"] })
    );
    expect(h.rpc).toHaveBeenCalledWith("set_painel_layout", {
      p_layout: [
        { w: "projetos_numeros", s: "meia", z: "topo" },
        { w: "gestao_carga_equipe", s: "meia" },
        { w: "projetos_prazos_15", s: "meia" },
        { w: "projetos_pontualidade", s: "meia" },
      ],
    });
    expect(insercoesDeFluxo()[0]?.payload).toMatchObject({
      etapas: [
        { nome: "Arquitetura", ordem: 1 },
        { nome: "Estrutural", ordem: 2 },
      ],
    });
    expect(h.calls.find((c) => c.table === "profiles" && c.op === "update")?.payload).toEqual({
      funcao: "coordenador",
    });
    expect(updates()[1]?.payload).toEqual({
      objetivo_inicial: "projetos",
      onboarding_completed: true,
      porte: "6-15",
      disciplinas: ["arquitetura", "estrutural"],
    });
    const ultimo = rascunhos().at(-1)?.payload as Record<string, unknown>;
    expect(ultimo).toMatchObject({
      versao: 3,
      dores: ["prazos"],
      contexto: { tipoNegocio: "projeto", funcao: "coordenador", porte: "6-15", inicio: "projeto" },
    });
    expect(ultimo.concluido_em).toEqual(expect.any(String));
    expect(h.track).toHaveBeenCalledWith(
      "onboarding_personalizado",
      expect.objectContaining({ tipo_negocio: "projeto", modulos_ocultos: ["obras"], falhas: [] })
    );
    expect(h.refreshProfile).toHaveBeenCalled();
  });

  it("gestão de obra não pergunta disciplinas e tira Projetos do menu", async () => {
    renderPage();
    const user = userEvent.setup();
    await irParaWizard(user);
    await escolher(user, "radio", "Gestão e execução de obra");
    await user.click(continuar());
    expect(await screen.findByRole("heading", { name: "Que obra vocês fazem?" })).toBeInTheDocument();
    expect(screen.getByText("Pergunta 2 de 6")).toBeInTheDocument();
    expect(previa()).toHaveAccessibleName(/Menu: Início, Gestão, Obras\./);

    // Cada tipo de obra vira um cronograma pronto, e não há projeto de exemplo para quem não usa Projetos.
    await escolher(user, "button", "Reforma");
    expect(previa()).toHaveAccessibleName(/Cronogramas de obra: Reforma, cerca de \d+ dias\./);
    expect(previa()).not.toHaveAccessibleName(/projeto de exemplo/);
    await user.click(continuar());
    for (let i = 0; i < 4; i++) await user.click(pular());
    await user.click(botao(/Entrar na Pilar/));
    await screen.findByTestId("inicio");
    const cronogramas = h.calls.filter((c) => c.table === "fluxos_obra" && c.op === "insert");
    expect(cronogramas[0]?.payload).toMatchObject([{ empresa_id: "e1", nome: "Reforma" }]);
    expect(h.calls.some((c) => c.table === "projetos" && c.op === "insert")).toBe(false);
  });

  it("olhar antes de cadastrar abre o projeto de exemplo", async () => {
    renderPage();
    const user = userEvent.setup();
    await irParaWizard(user);
    await escolher(user, "radio", "Escritório de projeto");
    await user.click(continuar());
    for (let i = 0; i < 4; i++) await user.click(pular());
    await escolher(user, "radio", "Olhar antes de cadastrar");
    await user.click(continuar());
    await user.click(botao(/Ver o projeto de exemplo/));
    expect(await screen.findByTestId("destino")).toHaveTextContent("/projetos/ex1");
  });

  it("trazer o que já tenho abre a importação em Projetos", async () => {
    renderPage();
    const user = userEvent.setup();
    await irParaWizard(user);
    for (let i = 0; i < 5; i++) await user.click(pular());
    await escolher(user, "radio", "Trazer o que já tenho");
    await user.click(continuar());
    await user.click(botao(/Trazer meus projetos/));
    expect(await screen.findByTestId("destino")).toHaveTextContent("/projetos?new=importar");
  });

  it("exemplo que falha não assusta: a pessoa entra no Início sem aviso", async () => {
    h.resolve.mockImplementation((q) =>
      q.table === "projetos" && q.op === "insert" ? { error: { message: "boom" } } : padrao(q)
    );
    renderPage();
    const user = userEvent.setup();
    await irParaWizard(user);
    for (let i = 0; i < 6; i++) await user.click(pular());
    await user.click(botao(/Entrar na Pilar/));
    expect(await screen.findByTestId("inicio")).toBeInTheDocument();
    expect(h.toastWarning).not.toHaveBeenCalled();
    expect(h.track).toHaveBeenCalledWith("onboarding_personalizado", expect.objectContaining({ falhas: ["exemplo"] }));
  });

  it("na última tela dá para religar um módulo, e sobra sempre pelo menos um", async () => {
    renderPage();
    const user = userEvent.setup();
    await irParaWizard(user);
    await escolher(user, "radio", "Escritório de projeto");
    await user.click(continuar());
    for (let i = 0; i < 5; i++) await user.click(pular());

    await user.click(await screen.findByRole("switch", { name: "Mostrar Obras no menu" }));
    await user.click(screen.getByRole("switch", { name: "Mostrar Gestão no menu" }));
    await user.click(screen.getByRole("switch", { name: "Mostrar Projetos no menu" }));
    expect(screen.getByRole("switch", { name: "Mostrar Obras no menu" })).toBeDisabled();
    await user.click(botao(/Entrar na Pilar/));
    await screen.findByTestId("inicio");
    expect(h.rpc).toHaveBeenCalledWith(
      "set_modulos_ocultos",
      expect.objectContaining({ p_modulos: ["gestao", "projetos"] })
    );
  });

  it("pular tudo conclui com o app padrão, sem layout nem fluxo", async () => {
    renderPage();
    const user = userEvent.setup();
    await irParaWizard(user);
    for (let i = 0; i < 6; i++) await user.click(pular());
    await user.click(botao(/Entrar na Pilar/));
    expect(await screen.findByTestId("inicio")).toBeInTheDocument();
    expect(updates()[1]?.payload).toEqual({ objetivo_inicial: "gestao", onboarding_completed: true });
    expect(h.rpc).not.toHaveBeenCalledWith("set_painel_layout", expect.anything());
    expect(insercoesDeFluxo()).toHaveLength(0);
  });

  it("quem já tem fluxo não ganha outro", async () => {
    h.resolve.mockImplementation((q) =>
      q.table === "fluxos_disciplinas" && q.op === "select" ? { data: [{ id: "f1" }] } : { error: null }
    );
    h.profile = { empresa_id: "e1", first_name: "Ana", empresas: { nome: "Alfa", disciplinas: ["estrutural"] } };
    renderPage();
    const user = userEvent.setup();
    await irParaWizard(user);
    await user.click(pular());
    // O que já se sabia entra marcado.
    expect(await screen.findByRole("button", { name: "Estrutural" })).toHaveAttribute("aria-pressed", "true");
    await user.click(continuar());
    for (let i = 0; i < 4; i++) await user.click(pular());
    await user.click(botao(/Entrar na Pilar/));
    await screen.findByTestId("inicio");
    expect(insercoesDeFluxo()).toHaveLength(0);
  });

  it("personalização que falha avisa, mas a pessoa entra", async () => {
    h.rpc.mockResolvedValue({ error: { message: "boom" } });
    renderPage();
    const user = userEvent.setup();
    await irParaWizard(user);
    for (let i = 0; i < 6; i++) await user.click(pular());
    await user.click(botao(/Entrar na Pilar/));
    expect(await screen.findByTestId("inicio")).toBeInTheDocument();
    expect(h.toastWarning).toHaveBeenCalledWith("Parte da personalização não foi salva", expect.anything());
  });

  it("no máximo 3 dores", async () => {
    renderPage();
    const user = userEvent.setup();
    await irParaWizard(user);
    for (let i = 0; i < 3; i++) await user.click(pular());
    for (const nome of [
      "Estouro de prazo e de cronograma",
      "Não sei quem está fazendo o quê",
      "Proposta lenta ou sem padrão",
    ]) {
      await escolher(user, "button", nome);
    }
    expect(screen.getByRole("button", { name: "Controle de obra: diário, medição, fornecedor" })).toBeDisabled();
  });

  it("falha ao guardar o rascunho avisa, mas não trava a pessoa", async () => {
    h.resolve.mockImplementation((q) =>
      q.table === "onboarding_respostas" && q.op === "upsert" ? { error: { message: "boom" } } : { error: null }
    );
    renderPage();
    const user = userEvent.setup();
    await irParaWizard(user);
    await user.click(pular());
    expect(await screen.findByRole("heading", { name: "O que vocês entregam?" })).toBeInTheDocument();
    await waitFor(() =>
      expect(h.toastError).toHaveBeenCalledWith("Não foi possível guardar suas respostas agora", expect.anything())
    );
  });

  const rascunho = (versao: number) => {
    h.resolve.mockImplementation((q) =>
      q.table === "onboarding_respostas" && q.op === "select"
        ? {
            data: {
              versao,
              dores: ["prazos"],
              dor_principal: "prazos",
              texto_livre: null,
              contexto: { tipoNegocio: "projeto" },
              etapa_atual: 5,
              concluido_em: null,
            },
          }
        : { error: null }
    );
  };

  it("quem fechou a aba volta de onde parou, sem refazer o escritório", async () => {
    rascunho(3);
    renderPage();
    expect(await screen.findByRole("heading", { name: "O que mais pesa hoje?" })).toBeInTheDocument();
    expect(screen.getByText("Pergunta 4 de 6")).toBeInTheDocument();
  });

  it("rascunho do questionário antigo recomeça do início", async () => {
    rascunho(2);
    renderPage();
    await irParaWizard(userEvent.setup());
    expect(screen.getByText("Pergunta 1 de 6")).toBeInTheDocument();
  });
});
