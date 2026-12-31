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
const bloqueios = new Set<string>();
const nivel = async (nome: string, rotulo: string) =>
  within(await screen.findByRole("radiogroup", { name: `Acesso: ${nome}` })).getByRole("radio", { name: rotulo });
async function autorizar(user: ReturnType<typeof userEvent.setup>, nome = "Lançamentos e baixas") {
  await user.click(await nivel(nome, "Editar"));
  const dialog = await screen.findByRole("alertdialog");
  await user.click(within(dialog).getByRole("button", { name: "Autorizar" }));
}

beforeEach(() => {
  vi.resetAllMocks();
  autorizado = false;
  projetosAutorizado = false;
  tarefasAutorizado = false;
  leadsAutorizado = false;
  cadastros.clear();
  bloqueios.clear();
  grants = [grant];
  h.isImpersonating = false;
  h.can.mockReturnValue(true);
  h.list.mockImplementation(async () => ({ data: grants, error: null }));
  h.rpc.mockImplementation(async (nome: string, args: Record<string, unknown>) => {
    if (nome === "mcp_consulta_bloqueios") return { data: [...bloqueios], error: null };
    if (nome === "mcp_consulta_bloquear") {
      for (const d of args.p_dominios as string[]) {
        if (args.p_bloquear) bloqueios.add(d);
        else bloqueios.delete(d);
      }
      return { data: !!args.p_bloquear, error: null };
    }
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
    if (nome === "mcp_acao_permissao") return { data: cadastros.has(args.p_dominio as string), error: null };
    if (nome === "mcp_acao_definir_permissao") {
      if (args.p_permitir) cadastros.add(args.p_dominio as string);
      else cadastros.delete(args.p_dominio as string);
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
  it("editar projetos não concede financeiro", async () => {
    const user = abrir();
    await autorizar(user, "Projetos");
    await waitFor(async () => expect(await nivel("Projetos", "Editar")).toBeChecked());
    expect(h.rpc).toHaveBeenCalledWith("mcp_projetos_definir_permissao", { p_client_id: "app1", p_permitir: true });
    expect(cadastros.has("novos_projetos")).toBe(true);
    expect(h.rpc).not.toHaveBeenCalledWith("mcp_financeiro_definir_permissao", expect.anything());
  });

  it("editar exige confirmação; baixar vale na hora", async () => {
    const user = abrir();
    await user.click(await nivel("Lançamentos e baixas", "Editar"));
    const dialog = await screen.findByRole("alertdialog");
    expect(h.rpc).not.toHaveBeenCalledWith("mcp_financeiro_definir_permissao", expect.anything());
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await autorizar(user);
    await waitFor(async () => expect(await nivel("Lançamentos e baixas", "Editar")).toBeChecked());
    await user.click(await nivel("Lançamentos e baixas", "Consultar"));
    await waitFor(async () => expect(await nivel("Lançamentos e baixas", "Consultar")).toBeChecked());
    expect(autorizado).toBe(false);
  });

  it("sem acesso bloqueia a consulta e voltar a consultar libera", async () => {
    const user = abrir();
    await user.click(await nivel("Leads", "Sem acesso"));
    await waitFor(async () => expect(await nivel("Leads", "Sem acesso")).toBeChecked());
    expect([...bloqueios]).toEqual(["leads"]);
    await user.click(await nivel("Leads", "Consultar"));
    await waitFor(() => expect(bloqueios.size).toBe(0));
  });

  it("a linha Tudo muda todas as áreas", async () => {
    const user = abrir();
    await autorizar(user, "Tudo");
    await waitFor(async () => expect(await nivel("Tudo", "Editar")).toBeChecked());
    expect(tarefasAutorizado).toBe(true);
    expect(cadastros.size).toBe(8);
    await user.click(await nivel("Tudo", "Sem acesso"));
    await waitFor(async () => expect(await nivel("Tudo", "Sem acesso")).toBeChecked());
    expect(bloqueios.size).toBe(11);
    expect(cadastros.size).toBe(0);
    expect(tarefasAutorizado || projetosAutorizado || leadsAutorizado || autorizado).toBe(false);
  });

  it("documentos não oferece consultar", async () => {
    abrir();
    const grupo = await screen.findByRole("radiogroup", { name: "Acesso: Documentos" });
    expect(within(grupo).queryByRole("radio", { name: "Consultar" })).not.toBeInTheDocument();
  });

  it("tarefas dependem de projetos", async () => {
    const user = abrir();
    expect(await nivel("Tarefas", "Editar")).toBeDisabled();
    await autorizar(user, "Projetos");
    await waitFor(async () => expect(await nivel("Tarefas", "Editar")).toBeEnabled());
    await autorizar(user, "Tarefas");
    await waitFor(async () => expect(await nivel("Tarefas", "Editar")).toBeChecked());
    await user.click(await nivel("Projetos", "Consultar"));
    await waitFor(async () => expect(await nivel("Tarefas", "Consultar")).toBeChecked());
  });

  it("junta as reconexões, mostra a mais recente e limpa as antigas", async () => {
    grants = [
      { client: { id: "velho", name: "Claude" }, granted_at: "2026-01-02T10:00:00Z" },
      { client: { id: "novo", name: "Claude" }, granted_at: "2026-02-03T10:00:00Z" },
    ];
    const user = abrir();
    expect(await screen.findAllByRole("radiogroup")).toHaveLength(12);
    await user.click(screen.getByRole("button", { name: "Desconectar conexões antigas (1)" }));
    await waitFor(() => expect(h.revoke).toHaveBeenCalledWith({ clientId: "velho" }));
    expect(h.revoke).not.toHaveBeenCalledWith({ clientId: "novo" });
  });

  it("não autoriza se a RPC devolver resultado inesperado", async () => {
    h.rpc.mockImplementation(async (nome: string) => ({
      data: nome === "mcp_consulta_bloqueios" ? [] : false,
      error: null,
    }));
    const user = abrir();
    await autorizar(user);
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    expect(h.toast.success).not.toHaveBeenCalled();
  });

  it("permissão indisponível trava os níveis", async () => {
    grants = [{ client: { id: "app1" } }];
    h.rpc.mockResolvedValue({ data: null, error: { message: "negado" } });
    abrir();
    expect((await screen.findAllByText("Indisponível"))[0]).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Aplicativo externo" })).toBeInTheDocument();
    expect(await nivel("Lançamentos e baixas", "Editar")).toBeDisabled();
  });

  it.each(["sem edição", "impersonação"])("desabilita editar em %s", async (modo) => {
    h.can.mockReturnValue(modo !== "sem edição");
    h.isImpersonating = modo === "impersonação";
    abrir();
    expect(await nivel("Lançamentos e baixas", "Editar")).toBeDisabled();
  });

  it("abre o histórico", async () => {
    const user = abrir();
    await user.click(await screen.findByRole("button", { name: "Ver histórico" }));
    expect(historico).toHaveBeenCalled();
  });
});
