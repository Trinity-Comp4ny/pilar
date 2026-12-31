import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fake } from "@/pages/obras/testing/supabaseFake";
import type { TipoContato } from "@/lib/importarContatos";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/integrations/supabase/client", async () => ({
  supabase: (await import("@/pages/obras/testing/supabaseFake")).fake.supabase,
}));

import { ImportarContatosDialog } from "./ImportarContatosDialog";

const onClose = vi.fn();
const montar = (tipo: TipoContato) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ImportarContatosDialog tipo={tipo} onClose={onClose} />
    </QueryClientProvider>
  );
const subir = (tipo: TipoContato, csv: string) => {
  const arquivo = new File([csv], "lista.csv");
  Object.defineProperty(arquivo, "arrayBuffer", { value: async () => new TextEncoder().encode(csv).buffer });
  fireEvent.change(screen.getByLabelText(`Planilha de ${tipo}`), { target: { files: [arquivo] } });
};
let resposta: { data: unknown; error: unknown };

beforeEach(() => {
  vi.clearAllMocks();
  fake.reset();
  resposta = { data: null, error: null };
  fake.responder((c) =>
    c.op === "insert"
      ? resposta
      : {
          data: [
            c.tabela === "clientes" ? { nome: "Ana", cpf_cnpj: null } : { nome: "Ferro e Cia", cnpj: "11222333000181" },
          ],
          error: null,
        }
  );
  fake.rpc.mockResolvedValue({ data: "emp-1", error: null });
});

describe("ImportarContatosDialog", () => {
  it("arquivo que veio da conversa já abre conferido", async () => {
    const csv = "Nome;CNPJ\nBeto;";
    const arquivo = new File([csv], "lista.csv");
    Object.defineProperty(arquivo, "arrayBuffer", { value: async () => new TextEncoder().encode(csv).buffer });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ImportarContatosDialog tipo="clientes" onClose={onClose} arquivoInicial={arquivo} />
      </QueryClientProvider>
    );
    expect(await screen.findByText(/Vai entrar: 1 cliente/)).toBeInTheDocument();
  });

  it("mostra o que entra e grava tudo num insert só", async () => {
    montar("clientes");
    subir("clientes", "Nome;CNPJ\nAna;\nHorizonte;11.222.333/0001-81\nBeto;");
    expect(await screen.findByText(/Vai entrar: 2 clientes\. 1 já existe e fica como está\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Importar 2 clientes" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("2 clientes importados"));
    const gravacoes = fake.chamadas.filter((c) => c.op === "insert");
    expect(gravacoes).toHaveLength(1);
    expect(gravacoes[0].payload).toMatchObject([
      { empresa_id: "emp-1", nome: "Horizonte", cpf_cnpj: "11222333000181", tipo_pessoa: "PJ" },
      { nome: "Beto", cpf_cnpj: null, tipo_pessoa: null },
    ]);
    expect(onClose).toHaveBeenCalled();
  });

  it("documento de cadastro excluído: diz que nada entrou e mantém a janela", async () => {
    resposta = { data: null, error: { code: "23505" } };
    montar("fornecedores");
    subir("fornecedores", "Nome;Categoria\nVidros;Vidro");
    fireEvent.click(await screen.findByRole("button", { name: "Importar 1 fornecedor" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Nada foi importado", {
        description: expect.stringContaining("talvez excluído"),
      })
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it("fornecedor com CNPJ já cadastrado não entra, mesmo com outro nome", async () => {
    montar("fornecedores");
    subir("fornecedores", "Nome;CNPJ\nMadeireira Sul;11.222.333/0001-81");
    expect(await screen.findByText(/Nada novo nesta planilha\. 1 já existe/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Importar" })).toBeDisabled();
  });

  it("sem conferir os já cadastrados, não deixa importar", async () => {
    fake.responder(() => ({ data: null, error: new Error("rede") }));
    montar("clientes");
    subir("clientes", "Nome\nBeto");
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Importar" })).toBeDisabled();
  });
});
