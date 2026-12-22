import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MonitoramentoArquivosCard } from "./MonitoramentoArquivosCard";

const h = vi.hoisted(() => ({ admin: true, impersonating: false, rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" }, profile: { empresa_id: "e1" } }) }));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ isAdmin: h.admin, isImpersonating: h.impersonating }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: h.rpc, from: h.from } }));

function abrir() {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={cache}>
      <MonitoramentoArquivosCard projetoId="p1" canEdit />
    </QueryClientProvider>
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  h.admin = true;
  h.impersonating = false;
  h.from.mockImplementation((table: string) => {
    const chain = {
      select: () => chain,
      eq: () => chain,
      order: () => chain,
      limit: () =>
        Promise.resolve({ data: table === "drive_pastas" ? [{ id: "d1", nome: "Pasta de teste" }] : [], error: null }),
    };
    return chain;
  });
  h.rpc.mockImplementation((name: string) =>
    Promise.resolve({ data: name === "projeto_monitoramento_status" ? { ativo: false } : true, error: null })
  );
});
describe("MonitoramentoArquivosCard", () => {
  it("requer confirmação humana antes de autorizar uma pasta", async () => {
    abrir();
    await screen.findByText("Não autorizado");
    await userEvent.click(screen.getByRole("button", { name: "Autorizar" }));
    expect(h.rpc).not.toHaveBeenCalledWith("projeto_monitoramento_configurar", expect.anything());
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Autorizar" }));
    await waitFor(() =>
      expect(h.rpc).toHaveBeenCalledWith("projeto_monitoramento_configurar", {
        p_fonte: "drive",
        p_vinculo: "d1",
        p_permitir: true,
      })
    );
  });
  it("não oferece autorização quando o administrador simula outra conta", async () => {
    h.impersonating = true;
    abrir();
    await screen.findByText("Não autorizado");
    expect(screen.queryByRole("button", { name: "Autorizar" })).not.toBeInTheDocument();
  });
  it("distingue uma pasta em acompanhamento da primeira leitura", async () => {
    h.rpc.mockResolvedValue({ data: { ativo: true, baseline_pronto: false }, error: null });
    abrir();
    await screen.findByText("Aguardando primeira leitura");
    expect(screen.getByRole("button", { name: "Desativar" })).toBeInTheDocument();
  });
  it("falha de leitura aparece com o que fazer, e só na pasta autorizada", async () => {
    h.rpc.mockResolvedValue({ data: { ativo: true, baseline_pronto: true, ultimo_estado: "erro" }, error: null });
    abrir();
    await screen.findByText("Última leitura falhou");
    expect(screen.getByText(/Pode faltar versão nesta lista/)).toBeInTheDocument();
  });
});
