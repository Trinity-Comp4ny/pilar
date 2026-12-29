import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppsDeIa } from "./appsDeIa";
import { DetalheApp } from "./DetalheApp";

const h = vi.hoisted(() => ({
  list: vi.fn(),
  revoke: vi.fn(),
  rpc: vi.fn(),
  can: vi.fn(),
  isImpersonating: false,
  isAdmin: true,
  user: { id: "u1" },
  profile: { empresa_id: "e1" },
  toast: { error: vi.fn(), success: vi.fn() },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { oauth: { listGrants: h.list, revokeGrant: h.revoke } }, rpc: h.rpc },
}));
vi.mock("../PedidosDoApp", () => ({ PedidosDoApp: () => null }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => h }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => h }));
vi.mock("sonner", () => ({ toast: h.toast }));

const grant = { client: { id: "app1", name: "Assistente" } };
let autorizado = false;
let projetosAutorizado = false;
let tarefasAutorizado = false;
let leadsAutorizado = false;
let grants: Array<{ client: { id: string; name?: string }; granted_at?: string }>;
const historico = vi.fn();
function Tela() {
  const apps = useAppsDeIa();
  if (apps.isError) return <p>erro</p>;
  return (
    <>
      {apps.data?.map((app) => (
        <section key={app.nome} aria-label={app.nome}>
          <DetalheApp app={app} outras={[]} onMudou={() => apps.refetch()} onVerHistorico={historico} />
        </section>
      ))}
    </>
  );
}
function abrir() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Tela />
    </QueryClientProvider>
  );
  return userEvent.setup();
}
const cadastros = new Set<string>();
const chave = (nome: string) => screen.findByRole("switch", { name: `${nome}: permitir mudanças` });
async function decidir(user: ReturnType<typeof userEvent.setup>, acao: string, nome = "Financeiro") {
  await user.click(await chave(nome));
  const dialog = await screen.findByRole("alertdialog");
  await user.click(within(dialog).getByRole("button", { name: acao }));
}

beforeEach(() => {
  vi.resetAllMocks();
  autorizado = false;
  projetosAutorizado = false;
  tarefasAutorizado = false;
  leadsAutorizado = false;
  cadastros.clear();
  grants = [grant];
  h.isImpersonating = false;
  h.can.mockReturnValue(true);
  h.list.mockImplementation(async () => ({ data: grants, error: null }));
  h.rpc.mockImplementation(async (nome: string, args: { p_permitir?: boolean; p_dominio?: string }) => {
    if (nome === "mcp_projetos_permissao") return { data: projetosAutorizado, error: null };
    if (nome === "mcp_tarefas_permissao") return { data: tarefasAutorizado, error: null };
    if (nome === "mcp_leads_permissao") return { data: leadsAutorizado, error: null };
    if (nome === "mcp_leads_definir_permissao") {
      leadsAutorizado = !!args.p_permitir;
      return { data: leadsAutorizado, error: null };
    }
    if (nome === "mcp_tarefas_definir_permissao") {
      tarefasAutorizado = !!args.p_permitir;
      return { data: tarefasAutorizado, error: null };
    }
    if (nome === "mcp_projetos_definir_permissao") {
      projetosAutorizado = !!args.p_permitir;
      return { data: projetosAutorizado, error: null };
    }
    if (nome === "mcp_acao_permissao") return { data: cadastros.has(args.p_dominio!), error: null };
    if (nome === "mcp_acao_definir_permissao") {
      if (args.p_permitir) cadastros.add(args.p_dominio!);
      else cadastros.delete(args.p_dominio!);
      return { data: !!args.p_permitir, error: null };
    }
    if (nome === "mcp_financeiro_permissao") return { data: autorizado, error: null };
    autorizado = !!args.p_permitir;
    return { data: autorizado, error: null };
  });
  h.revoke.mockImplementation(async () => {
    grants = [];
    return { error: null };
  });
});

describe("DetalheApp", () => {
  it("autoriza projetos sem conceder financeiro", async () => {
    const user = abrir();
    await decidir(user, "Autorizar", "Projetos");
    await waitFor(async () => expect(await chave("Projetos")).toBeChecked());
    expect(h.rpc).toHaveBeenCalledWith("mcp_projetos_definir_permissao", { p_client_id: "app1", p_permitir: true });
    expect(h.rpc).not.toHaveBeenCalledWith("mcp_financeiro_definir_permissao", expect.anything());
  });

  it("exige confirmação para autorizar e revogar", async () => {
    const user = abrir();
    await user.click(await chave("Financeiro"));
    const dialog = await screen.findByRole("alertdialog");
    expect(h.rpc).not.toHaveBeenCalledWith("mcp_financeiro_definir_permissao", expect.anything());
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await decidir(user, "Autorizar");
    expect(await screen.findByText("Aprova na Pilar")).toBeInTheDocument();
    await decidir(user, "Revogar");
    await waitFor(() => expect(screen.queryByText("Aprova na Pilar")).not.toBeInTheDocument());
  });

  it("leads se liga sozinho, sem depender de projetos", async () => {
    const user = abrir();
    await decidir(user, "Autorizar", "Leads");
    await waitFor(() =>
      expect(h.rpc).toHaveBeenCalledWith("mcp_leads_definir_permissao", { p_client_id: "app1", p_permitir: true })
    );
  });

  it("cada cadastro tem a própria autorização", async () => {
    const user = abrir();
    await decidir(user, "Autorizar", "Clientes");
    await waitFor(async () => expect(await chave("Clientes")).toBeChecked());
    expect(h.rpc).toHaveBeenCalledWith("mcp_acao_definir_permissao", {
      p_client_id: "app1",
      p_dominio: "clientes",
      p_permitir: true,
    });
    expect(await chave("Propostas")).not.toBeChecked();
  });

  it("tarefas dependem de projetos", async () => {
    const user = abrir();
    expect(await chave("Tarefas")).toBeDisabled();
    await decidir(user, "Autorizar", "Projetos");
    await waitFor(async () => expect(await chave("Tarefas")).toBeEnabled());
    await decidir(user, "Autorizar", "Tarefas");
    await waitFor(async () => expect(await chave("Tarefas")).toBeChecked());
  });

  it("junta as reconexões, mostra a mais recente e limpa as antigas", async () => {
    grants = [
      { client: { id: "velho", name: "Claude" }, granted_at: "2026-01-02T10:00:00Z" },
      { client: { id: "novo", name: "Claude" }, granted_at: "2026-02-03T10:00:00Z" },
    ];
    const user = abrir();
    expect(await screen.findAllByRole("switch")).toHaveLength(12);
    await user.click(screen.getByRole("button", { name: "Desconectar conexões antigas (1)" }));
    await waitFor(() => expect(h.revoke).toHaveBeenCalledWith({ clientId: "velho" }));
    expect(h.revoke).not.toHaveBeenCalledWith({ clientId: "novo" });
  });

  it("não autoriza se a RPC devolver resultado inesperado", async () => {
    h.rpc.mockResolvedValue({ data: false, error: null });
    const user = abrir();
    await decidir(user, "Autorizar");
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    expect(h.toast.success).not.toHaveBeenCalled();
  });

  it("permissão indisponível trava a chave", async () => {
    grants = [{ client: { id: "app1" } }];
    h.rpc.mockResolvedValue({ data: null, error: { message: "negado" } });
    abrir();
    expect((await screen.findAllByText("Indisponível"))[0]).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Aplicativo externo" })).toBeInTheDocument();
    expect(await chave("Financeiro")).toBeDisabled();
  });

  it.each(["sem edição", "impersonação"])("desabilita autorização em %s", async (modo) => {
    h.can.mockReturnValue(modo !== "sem edição");
    h.isImpersonating = modo === "impersonação";
    abrir();
    expect(await chave("Financeiro")).toBeDisabled();
  });

  it("abre o histórico", async () => {
    const user = abrir();
    await user.click(await screen.findByRole("button", { name: "Ver histórico" }));
    expect(historico).toHaveBeenCalled();
  });
});
