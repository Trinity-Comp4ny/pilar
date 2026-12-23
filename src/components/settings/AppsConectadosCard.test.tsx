import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppsConectadosCard } from "./AppsConectadosCard";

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
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => h }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => h }));
vi.mock("sonner", () => ({ toast: h.toast }));

const grant = { client: { id: "app1", name: "Assistente" } };
let autorizado = false;
let projetosAutorizado = false;
let tarefasAutorizado = false;
let grants: Array<{ client: { id: string; name?: string } }>;
function abrir() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AppsConectadosCard />
    </QueryClientProvider>
  );
  return userEvent.setup();
}
async function decidir(user: ReturnType<typeof userEvent.setup>, acao: string) {
  await user.click(await screen.findByRole("button", { name: acao }));
  const dialog = await screen.findByRole("alertdialog");
  await user.click(within(dialog).getByRole("button", { name: acao }));
}

beforeEach(() => {
  vi.resetAllMocks();
  autorizado = false;
  projetosAutorizado = false;
  tarefasAutorizado = false;
  grants = [grant];
  h.isImpersonating = false;
  h.can.mockReturnValue(true);
  h.list.mockImplementation(async () => ({ data: grants, error: null }));
  h.rpc.mockImplementation(async (nome: string, args: { p_permitir?: boolean }) => {
    if (nome === "mcp_projetos_permissao") return { data: projetosAutorizado, error: null };
    if (nome === "mcp_tarefas_permissao") return { data: tarefasAutorizado, error: null };
    if (nome === "mcp_tarefas_definir_permissao") {
      tarefasAutorizado = !!args.p_permitir;
      return { data: tarefasAutorizado, error: null };
    }
    if (nome === "mcp_projetos_definir_permissao") {
      projetosAutorizado = !!args.p_permitir;
      return { data: projetosAutorizado, error: null };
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

describe("AppsConectadosCard", () => {
  it("autoriza projetos sem conceder financeiro", async () => {
    const user = abrir();
    await user.click(await screen.findByRole("button", { name: "Autorizar projetos" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Autorizar" }));
    expect(await screen.findByRole("button", { name: "Revogar projetos" })).toBeInTheDocument();
    expect(h.rpc).toHaveBeenCalledWith("mcp_projetos_definir_permissao", { p_client_id: "app1", p_permitir: true });
    expect(h.rpc).not.toHaveBeenCalledWith("mcp_financeiro_definir_permissao", expect.anything());
  });
  it("lista o aplicativo e exige confirmação para autorizar e revogar", async () => {
    const user = abrir();
    expect((await screen.findAllByText("Somente consulta"))[0]).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Autorizar" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(h.rpc).not.toHaveBeenCalledWith("mcp_financeiro_definir_permissao", expect.anything());
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await decidir(user, "Autorizar");
    expect(await screen.findByText("Autorizado")).toBeInTheDocument();
    expect(h.rpc).toHaveBeenCalledWith("mcp_financeiro_definir_permissao", { p_client_id: "app1", p_permitir: true });
    await decidir(user, "Revogar");
    expect((await screen.findAllByText("Somente consulta"))[0]).toBeInTheDocument();
    expect(h.rpc).toHaveBeenCalledWith("mcp_financeiro_definir_permissao", { p_client_id: "app1", p_permitir: false });
  });

  it("desconecta OAuth mesmo se a RPC granular recusar ou falhar", async () => {
    h.rpc.mockImplementation(async (nome: string) => {
      if (nome === "mcp_projetos_permissao" || nome === "mcp_tarefas_permissao") return { data: false, error: null };
      if (nome === "mcp_financeiro_permissao") return { data: true, error: null };
      throw new Error("RPC indisponível");
    });
    const user = abrir();
    await decidir(user, "Desconectar");
    expect(await screen.findByText("Nenhum aplicativo externo conectado.")).toBeInTheDocument();
    expect(h.revoke).toHaveBeenCalledWith({ clientId: "app1" });
  });

  it("mostra falha de revogação OAuth sem afirmar sucesso", async () => {
    h.revoke.mockResolvedValue({ error: new Error("falha") });
    const user = abrir();
    await decidir(user, "Desconectar");
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    expect(h.toast.success).not.toHaveBeenCalled();
  });

  it("não autoriza se a RPC devolver resultado inesperado", async () => {
    h.rpc.mockResolvedValue({ data: false, error: null });
    const user = abrir();
    await decidir(user, "Autorizar");
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    expect(h.toast.success).not.toHaveBeenCalled();
  });

  it("desabilita autorização com permissão indisponível e nome ausente", async () => {
    grants = [{ client: { id: "app1" } }];
    h.rpc.mockResolvedValue({ data: null, error: { message: "negado" } });
    abrir();
    expect(await screen.findByText("Aplicativo externo")).toBeInTheDocument();
    expect(screen.getAllByText("Permissão indisponível")[0]).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Autorizar" })).toBeDisabled();
  });

  it.each(["sem edição", "impersonação"])("desabilita autorização em %s", async (modo) => {
    h.can.mockReturnValue(modo !== "sem edição");
    h.isImpersonating = modo === "impersonação";
    abrir();
    expect(await screen.findByRole("button", { name: "Autorizar" })).toBeDisabled();
  });

  it("permite atualizar lista após erro e mostra estado vazio", async () => {
    h.list
      .mockResolvedValueOnce({ data: null, error: new Error("falha") })
      .mockResolvedValue({ data: [], error: null });
    const user = abrir();
    await user.click(await screen.findByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByText("Nenhum aplicativo externo conectado.")).toBeInTheDocument();
  });
});

it("separate task opt-in requires Projects permission and can be revoked", async () => {
  const user = abrir();
  expect(await screen.findByRole("button", { name: "Autorizar tarefas" })).toBeDisabled();
  await user.click(await screen.findByRole("button", { name: "Autorizar projetos" }));
  let dialog = await screen.findByRole("alertdialog");
  await user.click(within(dialog).getByRole("button", { name: "Autorizar" }));
  await user.click(await screen.findByRole("button", { name: "Autorizar tarefas" }));
  dialog = await screen.findByRole("alertdialog");
  await user.click(within(dialog).getByRole("button", { name: "Autorizar" }));
  expect(await screen.findByRole("button", { name: "Revogar tarefas" })).toBeInTheDocument();
  expect(h.rpc).toHaveBeenCalledWith("mcp_tarefas_definir_permissao", { p_client_id: "app1", p_permitir: true });
  await user.click(screen.getByRole("button", { name: "Revogar tarefas" }));
  dialog = await screen.findByRole("alertdialog");
  await user.click(within(dialog).getByRole("button", { name: "Revogar" }));
  expect(await screen.findByRole("button", { name: "Autorizar tarefas" })).toBeInTheDocument();
  expect(h.rpc).toHaveBeenCalledWith("mcp_tarefas_definir_permissao", { p_client_id: "app1", p_permitir: false });
});
