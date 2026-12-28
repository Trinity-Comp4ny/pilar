import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { invocar, rpc, from, toast } = vi.hoisted(() => ({
  invocar: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("@/lib/googleDrive", () => ({ invocar }));
vi.mock("@/lib/supabase", () => ({ supabase: { rpc, from } }));
vi.mock("sonner", () => ({ toast }));

import { LinhaAutodesk, AutodeskDisciplina } from "./Autodesk";

function montar(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
  return userEvent.setup();
}

beforeEach(() => {
  vi.resetAllMocks();
  rpc.mockResolvedValue({ data: [], error: null });
});

describe("LinhaAutodesk", () => {
  it("mostra a configuração pendente", async () => {
    invocar.mockResolvedValue({ configurado: false, conectado: false });
    montar(
      <ul>
        <LinhaAutodesk />
      </ul>
    );
    expect(await screen.findByText("Ainda não disponível")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("permite desconectar e atualiza o status", async () => {
    invocar
      .mockResolvedValueOnce({ configurado: true, conectado: true })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ configurado: true, conectado: false });
    const user = montar(
      <ul>
        <LinhaAutodesk />
      </ul>
    );
    await user.click(await screen.findByRole("button", { name: "Opções de Autodesk" }));
    await user.click(await screen.findByRole("menuitem", { name: "Desconectar" }));
    expect(invocar).toHaveBeenCalledTimes(1);
    const dialogo = await screen.findByRole("alertdialog");
    await user.click(within(dialogo).getByRole("button", { name: "Desconectar" }));
    expect(await screen.findByRole("button", { name: "Conectar Autodesk" })).toBeEnabled();
    expect(invocar).toHaveBeenCalledWith("autodesk", { acao: "desconectar" }, expect.any(String));
  });

  it("repete a consulta e informa falha ao conectar", async () => {
    invocar
      .mockRejectedValueOnce(new Error("Indisponível"))
      .mockResolvedValueOnce({ configurado: true, conectado: false })
      .mockRejectedValueOnce(new Error("Consentimento indisponível"));
    const user = montar(
      <ul>
        <LinhaAutodesk />
      </ul>
    );
    await user.click(await screen.findByRole("button", { name: "Tentar novamente" }));
    await user.click(await screen.findByRole("button", { name: "Conectar Autodesk" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Consentimento indisponível"));
  });
});

describe("AutodeskDisciplina", () => {
  it("inicia a conexão com retorno para a disciplina", async () => {
    invocar
      .mockResolvedValueOnce({ configurado: true, conectado: false })
      .mockRejectedValueOnce(new Error("Consentimento indisponível"));
    const user = montar(<AutodeskDisciplina disciplina="disciplina" />);
    const conectar = await screen.findByRole("button", { name: "Conectar Autodesk" });
    await waitFor(() => expect(conectar).toBeEnabled());
    await user.click(conectar);
    await waitFor(() =>
      expect(invocar).toHaveBeenCalledWith(
        "autodesk",
        { acao: "iniciar", retorno: "/?disciplina=disciplina#disciplinas" },
        expect.any(String)
      )
    );
    expect(toast.error).toHaveBeenCalledWith("Consentimento indisponível");
  });

  it("navega nos projetos, pagina, vincula e desvincula um arquivo", async () => {
    const url = "https://acc.autodesk.com/docs/files";
    let vinculado = false;
    rpc.mockImplementation(async (acao: string) => {
      if (acao === "autodesk_vincular") vinculado = true;
      if (acao === "autodesk_desvincular") vinculado = false;
      return { data: vinculado ? [{ id: "recurso", nome: "Planta vinculada", url }] : [], error: null };
    });
    invocar.mockImplementation(
      async (_fn: string, nivel: { hub?: string; project?: string; folder?: string; page?: string }) => {
        if ("acao" in nivel && nivel.acao === "status") return { configurado: true, conectado: true };
        if (nivel.page) return { itens: [{ id: "planta", nome: "Planta", tipo: "items", url }], proxima: null };
        if (nivel.folder) return { itens: [], proxima: "pagina-2" };
        if (nivel.project) return { itens: [{ id: "pasta", nome: "Pasta", tipo: "folders", url }], proxima: null };
        if (nivel.hub) return { itens: [{ id: "projeto", nome: "Projeto", tipo: "projects", url }], proxima: null };
        return { itens: [{ id: "hub", nome: "Hub", tipo: "hubs", url: "" }], proxima: null };
      }
    );

    const user = montar(<AutodeskDisciplina disciplina="disciplina" />);
    await user.click(await screen.findByRole("button", { name: "Vincular da Autodesk" }));
    for (const name of ["Hub", "Projeto", "Pasta", "Próxima página", "Vincular"]) {
      await user.click(await screen.findByRole("button", { name }));
    }
    expect(await screen.findByRole("link", { name: "Planta vinculada" })).toHaveAttribute("href", url);
    expect(rpc).toHaveBeenCalledWith(
      "autodesk_vincular",
      expect.objectContaining({
        p_disciplina: "disciplina",
        p_projeto_externo: "projeto",
        p_recurso: "planta",
      })
    );
    await user.click(screen.getByRole("button", { name: "Desvincular" }));
    await waitFor(() => expect(screen.queryByRole("link", { name: "Planta vinculada" })).not.toBeInTheDocument());
    expect(rpc).toHaveBeenCalledWith("autodesk_desvincular", { p_disciplina: "disciplina", p_recurso: "recurso" });
    await user.click(screen.getByRole("button", { name: "Voltar" }));
    expect(await screen.findByText("Nenhum item disponível nesta conta ou pasta.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Fechar seleção" }));
    expect(screen.queryByRole("button", { name: "Voltar" })).not.toBeInTheDocument();
  });

  it("permite tentar recarregar vínculos e indica falha na listagem", async () => {
    rpc.mockResolvedValueOnce({ error: new Error("Falha no vínculo") });
    invocar
      .mockResolvedValueOnce({ configurado: true, conectado: true })
      .mockRejectedValueOnce(new Error("Conta indisponível"));
    const user = montar(<AutodeskDisciplina disciplina="disciplina" />);
    await user.click(await screen.findByRole("button", { name: "Recarregar vínculos" }));
    await user.click(await screen.findByRole("button", { name: "Vincular da Autodesk" }));
    expect(await screen.findByText(/Conta indisponível/)).toBeVisible();
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});

it("vincula o projeto Autodesk sem escolher uma disciplina", async () => {
  const consulta = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    then: (resolve: (value: { data: []; error: null }) => unknown) => resolve({ data: [], error: null }),
  };
  from.mockReturnValue(consulta);
  invocar
    .mockResolvedValueOnce({ configurado: true, conectado: true })
    .mockResolvedValueOnce({ itens: [{ id: "hub", nome: "Hub", tipo: "hubs", url: "" }], proxima: null })
    .mockResolvedValueOnce({
      itens: [
        {
          id: "b.projeto",
          nome: "Projeto Autodesk",
          tipo: "projects",
          url: "https://acc.autodesk.com/projeto",
        },
      ],
      proxima: null,
    });
  const user = montar(<AutodeskDisciplina projetoId="projeto-pilar" canEdit />);
  await user.click(await screen.findByRole("button", { name: "Vincular ao projeto inteiro" }));
  await user.click(await screen.findByRole("button", { name: "Hub" }));
  await user.click(await screen.findByRole("button", { name: "Vincular" }));
  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith(
      "autodesk_vincular_projeto",
      expect.objectContaining({ p_projeto: "projeto-pilar", p_recurso: "b.projeto" })
    )
  );
  expect(consulta.eq).toHaveBeenCalledWith("vinculado_ao_projeto", true);
});
