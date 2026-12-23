import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OnboardingChecklist } from "./OnboardingChecklist";

const h = vi.hoisted(() => ({
  temAviso: false,
  isMobile: false,
  navigate: vi.fn(),
  isAdmin: true,
  progress: {} as Record<string, unknown>,
  state: { dismissed: false, completed_at: null as string | null },
  dismiss: vi.fn(),
  setCompleted: vi.fn(),
}));

vi.mock("@/lib/avisosCanto", () => ({ useTemAvisoNoCanto: () => h.temAviso }));
vi.mock("@/hooks/use-tela-estreita", () => ({ useTelaEstreita: () => h.isMobile }));
vi.mock("react-router-dom", () => ({ useNavigate: () => h.navigate }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ isAdmin: h.isAdmin }) }));
vi.mock("@/hooks/useOnboardingProgress", () => ({ useOnboardingProgress: () => h.progress }));
vi.mock("@/hooks/useOnboardingState", () => ({
  useOnboardingState: () => ({ state: h.state, dismiss: h.dismiss, setCompleted: h.setCompleted }),
}));

const SECOES = [
  {
    pilar: "gestao",
    label: "Gestão",
    done: 1,
    total: 2,
    steps: [
      {
        key: "cliente",
        titulo: "Cadastrar cliente",
        descricao: "Primeiro cliente",
        rota: "/gestao/clientes",
        done: true,
        bloqueadoPor: [],
        sugeridoAntes: [],
      },
      {
        key: "convite",
        titulo: "Convidar equipe",
        descricao: "Traga o time",
        rota: "/gestao/equipe",
        done: false,
        opcional: true,
        bloqueadoPor: [],
        sugeridoAntes: [],
      },
    ],
  },
  {
    pilar: "projetos",
    label: "Projetos",
    done: 1,
    total: 1,
    steps: [
      {
        key: "proj",
        titulo: "Criar projeto",
        descricao: "d",
        rota: "/projetos",
        done: true,
        bloqueadoPor: [],
        sugeridoAntes: [],
      },
    ],
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  h.isAdmin = true;
  h.isMobile = false;
  h.state = { dismissed: false, completed_at: null };
  h.progress = {
    hasEmpresa: true,
    loading: false,
    sections: SECOES,
    doneSteps: 2,
    totalSteps: 3,
    percent: 67,
    allDone: false,
  };
});

describe("OnboardingChecklist", () => {
  it("no celular nasce minimizado e abre no toque", async () => {
    h.isMobile = true;
    const user = userEvent.setup();
    render(<OnboardingChecklist />);
    expect(screen.queryByText(/2 de 3 concluídos/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Primeiros passos/ }));
    expect(screen.getByText(/2 de 3 concluídos/)).toBeInTheDocument();
  });

  it("convidado (não admin) também vê os primeiros passos (SPEC 149)", () => {
    h.isAdmin = false;
    render(<OnboardingChecklist />);
    expect(screen.getByText(/2 de 3 concluídos · 67%/)).toBeInTheDocument();
  });

  it.each([
    ["sem empresa", () => (h.progress.hasEmpresa = false)],
    ["carregando", () => (h.progress.loading = true)],
    ["dispensado", () => (h.state.dismissed = true)],
    ["sem seções", () => (h.progress.sections = [])],
  ])("%s não mostra nada", (_nome, preparar) => {
    preparar();
    const { container } = render(<OnboardingChecklist />);
    expect(container).toBeEmptyDOMElement();
  });

  it("mostra progresso, passos e navega no passo pendente", async () => {
    const user = userEvent.setup();
    render(<OnboardingChecklist />);
    expect(screen.getByText(/2 de 3 concluídos · 67%/)).toBeInTheDocument();
    expect(screen.getByText("opcional")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Cadastrar cliente/ })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /Convidar equipe/ }));
    expect(h.navigate).toHaveBeenCalledWith("/gestao/equipe");
  });

  it("singular quando só um passo foi concluído", () => {
    h.progress.doneSteps = 1;
    render(<OnboardingChecklist />);
    expect(screen.getByText(/1 de 3 concluído ·/)).toBeInTheDocument();
  });

  it("só a primeira seção com passo pendente vem aberta, para o painel caber na tela", async () => {
    const user = userEvent.setup();
    render(<OnboardingChecklist />);
    expect(screen.getByText("Convidar equipe")).toBeInTheDocument();
    expect(screen.queryByText("Criar projeto")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Projetos/ }));
    expect(screen.getByText("Criar projeto")).toBeInTheDocument();
  });

  it("seção recolhe e expande", async () => {
    const user = userEvent.setup();
    render(<OnboardingChecklist />);
    await user.click(screen.getByRole("button", { name: /Gestão/ }));
    expect(screen.queryByText("Convidar equipe")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Gestão/ }));
    expect(screen.getByText("Convidar equipe")).toBeInTheDocument();
  });

  it("minimiza para a pílula e reabre", async () => {
    const user = userEvent.setup();
    render(<OnboardingChecklist />);
    await user.click(screen.getByRole("button", { name: "Minimizar" }));
    const pilula = screen.getByRole("button", { name: /Primeiros passos/ });
    expect(pilula).toHaveTextContent("2/3");
    await user.click(pilula);
    expect(screen.getByRole("button", { name: "Dispensar" })).toBeInTheDocument();
  });

  it("com aviso no canto vira pílula, e o clique abre mesmo assim", async () => {
    h.temAviso = true;
    const user = userEvent.setup();
    render(<OnboardingChecklist />);
    const pilula = screen.getByRole("button", { name: /Primeiros passos/ });
    await user.click(pilula);
    expect(screen.getByRole("button", { name: "Dispensar" })).toBeInTheDocument();
    h.temAviso = false;
  });

  it("dispensar grava no banco", async () => {
    render(<OnboardingChecklist />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Dispensar" }));
    expect(h.dismiss).toHaveBeenCalled();
  });

  it("tudo feito: marca concluído uma vez e mostra o card final", async () => {
    h.progress = { ...h.progress, allDone: true, doneSteps: 3, percent: 100 };
    const { rerender } = render(<OnboardingChecklist />);
    expect(screen.getByText("Setup concluído")).toBeInTheDocument();
    expect(h.setCompleted).toHaveBeenCalledTimes(1);
    await userEvent.setup().click(screen.getByRole("button", { name: "Ok" }));
    expect(h.dismiss).toHaveBeenCalled();

    h.state = { dismissed: false, completed_at: "2026-11-01" };
    rerender(<OnboardingChecklist />);
    expect(h.setCompleted).toHaveBeenCalledTimes(1);
  });

  it("passo bloqueado mostra o que falta e leva ao pré-requisito (SPEC 165)", async () => {
    h.progress = {
      ...h.progress,
      sections: [
        {
          pilar: "gestao",
          label: "Gestão",
          done: 0,
          total: 2,
          steps: [
            {
              key: "cliente",
              titulo: "Cadastre um cliente",
              descricao: "Quem contrata",
              rota: "/gestao/clientes",
              done: false,
              bloqueadoPor: [],
              sugeridoAntes: [],
            },
            {
              key: "proposta",
              titulo: "Crie uma proposta",
              descricao: "Escopo e valor",
              rota: "/gestao/propostas",
              done: false,
              bloqueadoPor: [{ key: "cliente", titulo: "Cadastre um cliente", rota: "/gestao/clientes" }],
              sugeridoAntes: [],
            },
          ],
        },
      ],
    };
    render(<OnboardingChecklist />);
    const proposta = screen.getByRole("button", { name: /Crie uma proposta\. Antes: Cadastre um cliente/ });
    expect(proposta).toHaveTextContent("Falta: cliente.");
    await userEvent.setup().click(proposta);
    expect(h.navigate).toHaveBeenCalledWith("/gestao/clientes");
  });
});
