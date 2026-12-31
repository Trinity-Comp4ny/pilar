import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChainQuery, ChainResult } from "@/test/supabaseChain";

const h = vi.hoisted(() => ({
  enviar: vi.fn(),
  avisar: vi.fn(),
  resolve: (() => ({ data: [] })) as (q: ChainQuery) => ChainResult,
}));
vi.mock("@/integrations/supabase/client", async () => {
  const { createSupabaseFrom } = await import("@/test/supabaseChain");
  return { supabase: { from: createSupabaseFrom((q) => h.resolve(q)).from } };
});
vi.mock("@/hooks/useLancamentoAnexos", () => ({ enviarAnexos: h.enviar, avisarFalhaAnexos: h.avisar }));
vi.mock("@/components/cadastro/ImportadoresDoApp", () => ({
  ImportadorDoApp: (p: { tipo: string; arquivo: File; onImportado: () => void }) => (
    <button onClick={p.onImportado}>{`${p.tipo}:${p.arquivo.name}`}</button>
  ),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { arquivoDo, lembrarArquivo } from "./arquivos";
import { camposDoComprovante, OpcoesDoArquivo } from "./OpcoesDoArquivo";
import type { Leitura } from "./useChat";

const LIDO = {
  valor: 248.9,
  data: "2026-12-28",
  descricao: "Material",
  fornecedor_id: null,
  fornecedor_nome: "Papelaria Central",
  forma_pagamento: "PIX",
  pago: true,
  nota_fiscal: null,
  categoria_id: null,
} as never;
const onFeito = vi.fn();
const onResponder = vi.fn();
const montar = (leitura: Partial<Leitura>) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <OpcoesDoArquivo leitura={{ chave: "k", opcoes: [], ...leitura }} onFeito={onFeito} onResponder={onResponder} />
      </MemoryRouter>
    </QueryClientProvider>
  );
const tocar = (name: string) => userEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  vi.clearAllMocks();
  h.enviar.mockResolvedValue([]);
  h.resolve = () => ({ data: [] });
  lembrarArquivo("k", new File(["x"], "pix.pdf"));
});

describe("OpcoesDoArquivo", () => {
  it("lançar preenche a ficha e leva o arquivo junto", async () => {
    montar({ comprovante: LIDO, opcoes: [{ acao: "lancar", rotulo: "Lançar como despesa" }] });
    await tocar("Lançar como despesa");
    const { draft } = onResponder.mock.calls[0][0];
    expect(draft).toMatchObject({ entidade: "despesa", campos: { valor: 248.9, status: "Pago" } });
    expect(arquivoDo(draft.runId)?.name).toBe("pix.pdf");
  });

  it("compra no crédito fica em aberto, com competência no dia da compra", () => {
    const campos = camposDoComprovante({ ...(LIDO as object), forma_pagamento: "Cartão de Crédito" } as never);
    expect(campos).toMatchObject({ status: "Pendente", data_competencia: "2026-12-28", data_pagamento: undefined });
  });

  it("importar abre o importador do app com o arquivo e marca como feito", async () => {
    montar({ opcoes: [{ acao: "importar", tipo: "fornecedores", rotulo: "Conferir e importar 38" }] });
    await tocar("Conferir e importar 38");
    await tocar("fornecedores:pix.pdf");
    expect(onFeito).toHaveBeenCalledWith({ texto: "Importado.", rota: "/fornecedores", onde: "Ver em Fornecedores" });
  });

  it("a única despesa do mesmo valor já vem escolhida para anexar", async () => {
    h.resolve = () => ({
      data: [
        { id: "d1", descricao: "Papel A1", valor: 248.9, data_vencimento: "2026-12-28", grupo_parcela: null },
        { id: "d2", descricao: "Aluguel", valor: 900, data_vencimento: null, grupo_parcela: null },
      ],
    });
    montar({ comprovante: LIDO, opcoes: [{ acao: "anexar", rotulo: "Anexar a essa despesa" }] });
    await tocar("Anexar a essa despesa");
    await waitFor(() => expect(screen.getByRole("combobox")).toHaveTextContent("Papel A1"));
    await tocar("Anexar");
    await waitFor(() => expect(onFeito).toHaveBeenCalled());
    expect(h.enviar).toHaveBeenCalledWith(expect.objectContaining({ id: "d1" }), [
      expect.objectContaining({ tipo: "comprovante" }),
    ]);
  });

  it("falha ao anexar avisa e não marca como feito", async () => {
    h.enviar.mockResolvedValue(["pix.pdf"]);
    h.resolve = () => ({ data: [{ id: "d1", descricao: "Papel", valor: 248.9, data_vencimento: null }] });
    montar({ comprovante: LIDO, opcoes: [{ acao: "anexar", rotulo: "Anexar" }] });
    await tocar("Anexar");
    await waitFor(() => expect(screen.getByRole("combobox")).toHaveTextContent("Papel"));
    await userEvent.click(screen.getAllByRole("button", { name: "Anexar" }).at(-1)!);
    await waitFor(() => expect(h.avisar).toHaveBeenCalled());
    expect(onFeito).not.toHaveBeenCalled();
  });

  it("mostra os repetidos só quando pedem", async () => {
    montar({ repetidos: ["Ana", "Beto"] });
    expect(screen.queryByText("Ana")).not.toBeInTheDocument();
    await tocar("Ver os 2 repetidos");
    expect(screen.getByText("Ana")).toBeInTheDocument();
  });

  it("conversa reaberta não tem mais o arquivo: pede de novo", () => {
    montar({ chave: "outra", opcoes: [{ acao: "lancar", rotulo: "Lançar como despesa" }] });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText(/Mande de novo/)).toBeInTheDocument();
  });

  it("depois de feito, só o link", () => {
    montar({ feito: { texto: "Importado.", rota: "/clientes", onde: "Ver em Clientes" } });
    expect(screen.getByRole("link", { name: "Ver em Clientes" })).toHaveAttribute("href", "/clientes");
  });
});
