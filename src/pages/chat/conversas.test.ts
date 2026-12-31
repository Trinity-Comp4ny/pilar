import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { agrupar, type Conversa, paraMensagem } from "./conversas";

const HOJE = new Date(2026, 11, 31, 10);
const c = (id: string, dias: number, extra: Partial<Conversa> = {}): Conversa => ({
  id,
  titulo: `Conversa ${id}`,
  fixada_em: null,
  ultima_mensagem_em: new Date(2026, 11, 31 - dias, 9).toISOString(),
  ...extra,
});

describe("agrupar", () => {
  it("separa por data, com as fixadas em cima e sem grupo vazio", () => {
    const grupos = agrupar(
      [c("a", 0), c("b", 1), c("d", 7), c("e", 8), c("f", 90), c("g", 40, { fixada_em: HOJE.toISOString() })],
      "",
      HOJE
    );
    expect(grupos.map((g) => [g.rotulo, g.conversas.map((x) => x.id).join()])).toEqual([
      ["Fixadas", "g"],
      ["Hoje", "a"],
      ["Ontem", "b"],
      ["Últimos 7 dias", "d"],
      ["Últimos 30 dias", "e"],
      ["Mais antigas", "f"],
    ]);
  });

  it("a busca ignora acento e maiúscula", () => {
    const lista = [c("a", 0, { titulo: "Reunião de sócios" }), c("b", 0, { titulo: null })];
    expect(agrupar(lista, "REUNIAO", HOJE).flatMap((g) => g.conversas.map((x) => x.id))).toEqual(["a"]);
    expect(agrupar(lista, "sem nome", HOJE).flatMap((g) => g.conversas.map((x) => x.id))).toEqual(["b"]);
    expect(agrupar(lista, "nada", HOJE)).toEqual([]);
  });
});

describe("paraMensagem", () => {
  const linha = (meta: object | null) => ({ id: "m1", role: "assistant", content: "texto", meta: meta as never });
  const run = (status: string, entity_id: string | null = null) =>
    new Map([["r1", { id: "r1", status, result: { nome: "Ana" }, entity_id }]]);

  it("traz agente, fontes e voto guardados", () => {
    const meta = { agente: "projetos", agente_label: "Projetos", fontes: ["projetos"], avaliacao: "sim" };
    expect(paraMensagem(linha(meta), new Map())).toMatchObject({
      mensagemId: "m1",
      content: "texto",
      avaliacao: "sim",
      agentes: [{ agente: "projetos", fontes: ["projetos"] }],
    });
  });

  it("o rascunho volta na situação de agora", () => {
    const meta = { draft_run_id: "r1", entity_type: "cliente" };
    expect(paraMensagem(linha(meta), run("executed", "e1")).draft).toMatchObject({ status: "criado", entityId: "e1" });
    expect(paraMensagem(linha(meta), run("rejected")).draft).toMatchObject({ status: "cancelado" });
    expect(paraMensagem(linha(meta), run("awaiting_confirmation")).draft).toMatchObject({ status: "pendente" });
    // Pedido que não existe mais: fica o texto.
    expect(paraMensagem(linha(meta), new Map())).toMatchObject({ content: "texto" });
  });

  it("ação e cadastro voltam como card", () => {
    expect(paraMensagem(linha({ acao_run_id: "r1", operacao: "quitar" }), run("executed")).acao).toMatchObject({
      operacao: "quitar",
      status: "feito",
    });
    expect(paraMensagem(linha({ cadastro_run_id: "r9" }), new Map()).cadastroRunId).toBe("r9");
  });
});

it("arquivo da conversa volta como nome, sem as opções", () => {
  const arquivo = { nome: "a.pdf", tipo: "pdf", detalhe: "PDF, 1 KB" };
  expect(paraMensagem({ id: "1", role: "user", content: "x", meta: { arquivo } } as never, new Map())).toMatchObject({
    arquivo,
  });
  const resposta = paraMensagem(
    { id: "2", role: "assistant", content: "y", meta: { lido_de: "do PDF" } } as never,
    new Map()
  );
  expect(resposta.lidoDe).toBe("do PDF");
  expect(resposta.leitura).toBeUndefined();
});
