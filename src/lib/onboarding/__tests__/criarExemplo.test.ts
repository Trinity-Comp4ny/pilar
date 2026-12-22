import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChainQuery, ChainResult } from "@/test/supabaseChain";
import { criarProjetoDeExemplo } from "@/lib/onboarding/criarExemplo";
import { fluxoDoExemplo } from "@/lib/onboarding/personalizacao";

const h = vi.hoisted(() => ({
  resolve: vi.fn<(q: ChainQuery) => ChainResult>(),
  calls: [] as ChainQuery[],
}));
vi.mock("@/integrations/supabase/client", async () => {
  const { createSupabaseFrom } = await import("@/test/supabaseChain");
  const chain = createSupabaseFrom((q) => h.resolve(q));
  h.calls = chain.calls;
  return { supabase: { from: chain.from } };
});

const disciplinas = fluxoDoExemplo("projeto", ["arquitetura", "estrutural"])?.disciplinas ?? [];
const gravou = (tabela: string, op: string) => h.calls.filter((c) => c.table === tabela && c.op === op);
const existentes = (linhas: unknown[]) =>
  h.resolve.mockImplementation((q) =>
    q.table === "projetos" && q.op === "select" ? { data: linhas } : { data: { id: "novo" }, error: null }
  );

beforeEach(() => {
  h.calls.length = 0;
});

describe("criarProjetoDeExemplo", () => {
  it("empresa sem projeto ganha um, sem valor nem cliente, com as tarefas ligadas às disciplinas", async () => {
    existentes([]);
    expect(await criarProjetoDeExemplo(disciplinas, "e1")).toBe("novo");
    const projeto = gravou("projetos", "insert")[0].payload as Record<string, unknown>;
    expect(projeto).toMatchObject({ empresa_id: "e1", nome: "Projeto de exemplo", exemplo: true });
    expect(projeto).not.toHaveProperty("valor_contrato");
    expect(projeto).not.toHaveProperty("cliente_id");
    const linhas = gravou("projeto_disciplinas", "insert")[0].payload as { id: string; projeto_id: string }[];
    expect(linhas.map((l) => l.projeto_id)).toEqual(["novo", "novo"]);
    const tarefas = gravou("projeto_disciplina_checklist", "insert")[0].payload as { projeto_disciplina_id: string }[];
    expect(new Set(tarefas.map((t) => t.projeto_disciplina_id))).toEqual(new Set(linhas.map((l) => l.id)));
  });

  it("preenche o exemplo vazio que o cadastro criou, sem criar outro", async () => {
    existentes([{ id: "p1", nome: "Projeto de exemplo", exemplo: true, projeto_disciplinas: [] }]);
    expect(await criarProjetoDeExemplo(disciplinas, "e1")).toBe("p1");
    expect(gravou("projetos", "insert")).toHaveLength(0);
    expect(gravou("projetos", "update")).toHaveLength(1);
    expect(gravou("projeto_disciplinas", "insert")).toHaveLength(1);
  });

  it("exemplo já preenchido não é tocado", async () => {
    existentes([{ id: "p1", nome: "Projeto de exemplo", exemplo: true, projeto_disciplinas: [{ id: "d" }] }]);
    expect(await criarProjetoDeExemplo(disciplinas, "e1")).toBe("p1");
    expect(h.calls).toHaveLength(1);
  });

  it("quem já tem projeto de verdade, ou renomeou o exemplo, não ganha exemplo", async () => {
    for (const p of [
      { id: "p1", nome: "Edifício Aurora", exemplo: false, projeto_disciplinas: [] },
      { id: "p1", nome: "Casa da Praia", exemplo: true, projeto_disciplinas: [] },
    ]) {
      h.calls.length = 0;
      existentes([p]);
      expect(await criarProjetoDeExemplo(disciplinas, "e1")).toBeNull();
      expect(h.calls).toHaveLength(1);
    }
  });
});
