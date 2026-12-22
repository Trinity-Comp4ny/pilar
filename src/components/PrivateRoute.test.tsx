import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { ComponentType } from "react";
import type { ProfileWithEmpresa } from "@/contexts/AuthContext";

const mockUseAuth = vi.fn<
  () => {
    isAuthenticated: boolean;
    profile: ProfileWithEmpresa | null;
    loading: boolean;
    profileError: boolean;
    mfaChallengeRequired: boolean;
    user: null;
    signOut: () => Promise<void>;
    refreshProfile: () => Promise<void>;
  }
>();

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("./AccountRecoveryScreen", () => ({
  AccountRecoveryScreen: () => <div data-testid="recovery">Recuperação</div>,
}));

vi.mock("./Layout", () => ({
  default: () => <div data-testid="layout">Layout</div>,
}));

vi.mock("@/contexts/SettingsModalContext", () => ({
  useSettingsModal: () => ({ openSettings: vi.fn() }),
}));

// Mutado por teste antes de importar o componente (ver renderPrivateRoute).
let mockSubStatus: { status: string | null } | null = null;

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { signOut: vi.fn() },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({ maybeSingle: vi.fn(() => Promise.resolve({ data: mockSubStatus })) })),
      })),
    })),
  },
}));

const baseAuth = {
  user: null,
  profileError: false,
  signOut: vi.fn(),
  refreshProfile: vi.fn(),
  mfaChallengeRequired: false,
  hasVerifiedMfaFactor: false,
};

// PrivateRoute cacheia subStatus num módulo-singleton (subStatusCache) pra
// não reconsultar a cada navegação. Isso vaza entre testes se o componente
// for importado uma vez só: resetModules + reimport a cada teste garante
// cache limpo, coerente com o mockSubStatus que cada teste define antes.
// O Layout é falso e não desenha a página filha: o destino se confere pelo endereço.
function Endereco() {
  return <div data-testid="endereco">{useLocation().pathname}</div>;
}

async function renderPrivateRoute(initialRoute: string | { pathname: string; state: unknown } = "/inicio") {
  vi.resetModules();
  const { PrivateRoute } = (await import("./PrivateRoute")) as { PrivateRoute: ComponentType };

  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <Routes>
          <Route path="/" element={<div data-testid="landing">Landing</div>} />
          <Route element={<PrivateRoute />}>
            <Route path="/inicio" element={<div data-testid="inicio">Início</div>} />
            <Route path="/profile-setup" element={<div data-testid="profile-setup">Profile Setup</div>} />
            <Route path="/company-setup" element={<div data-testid="company-setup">Company Setup</div>} />
            <Route path="/gestao/clientes" element={null} />
            <Route path="/mfa" element={<div data-testid="mfa">MFA</div>} />
          </Route>
        </Routes>
        <Endereco />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("PrivateRoute", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSubStatus = null;
  });

  it("shows loading state initially", async () => {
    mockUseAuth.mockReturnValue({ ...baseAuth, isAuthenticated: false, profile: null, loading: true });
    await renderPrivateRoute();
    expect(screen.getByRole("status")).toHaveTextContent("Abrindo a Pilar");
  });

  it("redirects to landing when not authenticated", async () => {
    mockUseAuth.mockReturnValue({ ...baseAuth, isAuthenticated: false, profile: null, loading: false });
    await renderPrivateRoute();

    await waitFor(() => {
      expect(screen.getByTestId("landing")).toBeInTheDocument();
    });
  });

  it("renders layout when authenticated with complete profile", async () => {
    mockUseAuth.mockReturnValue({
      ...baseAuth,
      isAuthenticated: true,
      loading: false,
      profile: {
        id: "user-123",
        empresa_id: "empresa-123",
        nome: "João Silva",
        email: "joao@test.com",
        contato: "(11) 99999-9999",
        role: "user",
        onboarding_completed: true,
        empresas: { onboarding_completed: true } as ProfileWithEmpresa["empresas"],
      } as ProfileWithEmpresa,
    });

    await renderPrivateRoute();

    await waitFor(() => {
      expect(screen.getByTestId("layout")).toBeInTheDocument();
    });
  });

  it("SPEC 151: login que começou num pedido de conexão volta para a tela de autorização", async () => {
    sessionStorage.setItem("pilar_oauth_autorizacao", "auth_1234abcd");
    mockUseAuth.mockReturnValue({
      ...baseAuth,
      isAuthenticated: true,
      loading: false,
      profile: {
        id: "user-123",
        empresa_id: "empresa-123",
        role: "user",
        onboarding_completed: true,
        empresas: { onboarding_completed: true } as ProfileWithEmpresa["empresas"],
      } as ProfileWithEmpresa,
    });

    vi.resetModules();
    const { PrivateRoute } = (await import("./PrivateRoute")) as { PrivateRoute: ComponentType };
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={["/inicio"]}>
          <Routes>
            <Route path="/oauth/autorizar" element={<div data-testid="autorizar">Autorizar</div>} />
            <Route element={<PrivateRoute />}>
              <Route path="/inicio" element={<div data-testid="inicio">Início</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => expect(screen.getByTestId("autorizar")).toBeInTheDocument());
    sessionStorage.clear();
  });

  it("redirects to profile-setup when onboarding not completed", async () => {
    mockUseAuth.mockReturnValue({
      ...baseAuth,
      isAuthenticated: true,
      loading: false,
      profile: {
        id: "user-123",
        empresa_id: "empresa-123",
        nome: "test@email.com",
        email: "test@email.com",
        contato: null,
        role: "user",
        onboarding_completed: false,
        empresas: { onboarding_completed: true } as ProfileWithEmpresa["empresas"],
      } as ProfileWithEmpresa,
    });

    await renderPrivateRoute();

    await waitFor(() => {
      expect(screen.getByTestId("profile-setup")).toBeInTheDocument();
    });
  });

  it("redirects admin to company-setup when company onboarding not completed", async () => {
    mockUseAuth.mockReturnValue({
      ...baseAuth,
      isAuthenticated: true,
      loading: false,
      profile: {
        id: "user-123",
        empresa_id: "empresa-123",
        nome: "Admin User",
        email: "admin@test.com",
        contato: "(11) 99999-9999",
        role: "admin",
        onboarding_completed: true,
        empresas: { onboarding_completed: false } as ProfileWithEmpresa["empresas"],
      } as ProfileWithEmpresa,
    });

    await renderPrivateRoute();

    await waitFor(() => {
      expect(screen.getByTestId("company-setup")).toBeInTheDocument();
    });
  });

  it("quem conclui o onboarding segue para o começo que escolheu (SPEC 177)", async () => {
    mockUseAuth.mockReturnValue({
      ...baseAuth,
      isAuthenticated: true,
      loading: false,
      profile: {
        id: "user-123",
        empresa_id: "empresa-123",
        role: "admin",
        onboarding_completed: true,
        empresas: { onboarding_completed: true } as ProfileWithEmpresa["empresas"],
      } as ProfileWithEmpresa,
    });
    await renderPrivateRoute({ pathname: "/company-setup", state: { destino: "/gestao/clientes" } });
    await waitFor(() => expect(screen.getByTestId("endereco")).toHaveTextContent("/gestao/clientes"));
  });

  it("não empurra para /mfa/setup quem não tem MFA ativo (ADR 0031)", async () => {
    mockUseAuth.mockReturnValue({
      ...baseAuth,
      isAuthenticated: true,
      loading: false,
      profile: {
        id: "user-123",
        empresa_id: "empresa-123",
        nome: "Rafael",
        email: "rafael@empresa.com",
        contato: "(11) 99999-9999",
        role: "admin",
        onboarding_completed: true,
        empresas: { onboarding_completed: true } as ProfileWithEmpresa["empresas"],
      } as ProfileWithEmpresa,
    });

    await renderPrivateRoute();

    await waitFor(() => {
      expect(screen.getByTestId("layout")).toBeInTheDocument();
    });
  });

  it("bloqueia acesso total quando expired sem leitura_desde (nunca entrou em modo leitura)", async () => {
    mockSubStatus = { status: "expired" };
    mockUseAuth.mockReturnValue({
      ...baseAuth,
      isAuthenticated: true,
      loading: false,
      profile: {
        id: "user-123",
        empresa_id: "empresa-123",
        nome: "Admin User",
        email: "admin@test.com",
        contato: "(11) 99999-9999",
        role: "admin",
        onboarding_completed: true,
        empresas: { onboarding_completed: true, leitura_desde: null } as ProfileWithEmpresa["empresas"],
      } as ProfileWithEmpresa,
    });

    await renderPrivateRoute();

    await waitFor(() => {
      expect(screen.getByText("Acesso suspenso")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("layout")).not.toBeInTheDocument();
  });

  it("SPEC 098 Fase 3: expired com leitura_desde renderiza Layout com banner de somente leitura", async () => {
    mockSubStatus = { status: "expired" };
    mockUseAuth.mockReturnValue({
      ...baseAuth,
      isAuthenticated: true,
      loading: false,
      profile: {
        id: "user-123",
        empresa_id: "empresa-123",
        nome: "Admin User",
        email: "admin@test.com",
        contato: "(11) 99999-9999",
        role: "admin",
        onboarding_completed: true,
        empresas: {
          onboarding_completed: true,
          leitura_desde: "2026-06-01T00:00:00Z",
        } as ProfileWithEmpresa["empresas"],
      } as ProfileWithEmpresa,
    });

    await renderPrivateRoute();

    await waitFor(() => {
      expect(screen.getByTestId("layout")).toBeInTheDocument();
    });
    expect(screen.getByText("Somente leitura: o período de teste acabou")).toBeInTheDocument();
  });
  it.each(["/inicio", "/profile-setup", "/company-setup"])(
    "conta sem profile recebe recuperação em %s",
    async (route) => {
      mockUseAuth.mockReturnValue({ ...baseAuth, isAuthenticated: true, profile: null, loading: false });
      await renderPrivateRoute(route);
      expect(await screen.findByTestId("recovery")).toBeInTheDocument();
      expect(screen.queryByTestId("layout")).not.toBeInTheDocument();
    }
  );

  it("MFA tem prioridade sobre recuperação de profile", async () => {
    mockUseAuth.mockReturnValue({
      ...baseAuth,
      mfaChallengeRequired: true,
      isAuthenticated: true,
      profile: null,
      loading: false,
    });
    await renderPrivateRoute();
    expect(await screen.findByTestId("mfa")).toBeInTheDocument();
    expect(screen.queryByTestId("recovery")).not.toBeInTheDocument();
  });
  it("não consulta assinatura enquanto a conta não tem profile", async () => {
    mockUseAuth.mockReturnValue({ ...baseAuth, isAuthenticated: true, profile: null, loading: false });
    await renderPrivateRoute();
    await screen.findByTestId("recovery");
    const { supabase } = await import("@/integrations/supabase/client");
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it("troca de empresa não reutiliza assinatura da empresa anterior", async () => {
    vi.resetModules();
    const { PrivateRoute } = await import("./PrivateRoute");
    const completeProfile = (empresaId: string) =>
      ({
        id: "user-123",
        empresa_id: empresaId,
        role: "user",
        onboarding_completed: true,
        empresas: { onboarding_completed: true },
      }) as ProfileWithEmpresa;
    const tree = () => (
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={["/inicio"]}>
          <Routes>
            <Route element={<PrivateRoute />}>
              <Route path="/inicio" element={<div>Início</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );
    mockSubStatus = { status: "active" };
    mockUseAuth.mockReturnValue({ ...baseAuth, isAuthenticated: true, loading: false, profile: completeProfile("a") });
    const view = render(tree());
    expect(await screen.findByTestId("layout")).toBeInTheDocument();
    mockSubStatus = { status: "canceled" };
    mockUseAuth.mockReturnValue({ ...baseAuth, isAuthenticated: true, loading: false, profile: completeProfile("b") });
    view.rerender(tree());
    expect(await screen.findByText("Acesso suspenso")).toBeInTheDocument();
    expect(screen.queryByTestId("layout")).not.toBeInTheDocument();
  });
});
