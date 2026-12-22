import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createSupabaseFrom, type ChainResult } from "@/test/supabaseChain";

const h = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  pode: (_f: string, _a?: string): boolean => true,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: h.from, rpc: h.rpc } }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: h.pode }) }));

import { useCadastroRapido, type CadastroRapido } from "./useCadastroRapido";

let resposta: ChainResult;
let chamadas: ReturnType<typeof createSupabaseFrom>["calls"];
const qc = new QueryClient();
const montar = (tipo: CadastroRapido) =>
  renderHook(() => useCadastroRapido(tipo), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    ),
  }).result.current;

beforeEach(() => {
  resposta = { data: { id: "novo-1" } };
  const falso = createSupabaseFrom(() => resposta);
  chamadas = falso.calls;
  h.from.mockImplementation(falso.from);
  h.rpc.mockResolvedValue({ data: "emp-1", error: null });
  h.pode = () => true;
});

describe("useCadastroRapido", () => {
  it("cria na empresa da pessoa, com o tipo certo, e relê as listas", async () => {
    const relidas = vi.spyOn(qc, "invalidateQueries");
    await expect(montar("categoria_despesa")!("Marketing")).resolves.toBe("novo-1");
    expect(chamadas[0]).toMatchObject({
      table: "categorias_financeiras",
      op: "insert",
      payload: { nome: "Marketing", empresa_id: "emp-1", tipo: "Despesa" },
    });
    expect(relidas).toHaveBeenCalledWith({ queryKey: ["finance-aux-data"] });
  });

  it.each([
    ["categoria_receita", "categorias_financeiras"],
    ["centro_custo", "centros_custo"],
    ["fornecedor", "fornecedores"],
    ["cliente", "clientes"],
    ["disciplina", "disciplinas"],
  ] as const)("%s grava em %s", async (tipo, tabela) => {
    await montar(tipo)!("Nome");
    expect(chamadas[0].table).toBe(tabela);
  });

  it("sem empresa ou recusado pelo banco, a falha sobe para o campo", async () => {
    resposta = { error: new Error("negado") };
    await expect(montar("fornecedor")!("X")).rejects.toThrow("negado");
    h.rpc.mockResolvedValue({ data: null, error: null });
    await expect(montar("fornecedor")!("X")).rejects.toThrow("não associado");
  });

  it("quem não edita a área não ganha a criação", () => {
    h.pode = (f) => f === "clientes";
    expect(montar("fornecedor")).toBeUndefined();
    expect(montar("cliente")).toBeTypeOf("function");
    expect(montar("disciplina")).toBeUndefined();
    h.pode = (f) => f === "projetos";
    expect(montar("disciplina")).toBeTypeOf("function");
  });
});
