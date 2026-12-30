import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { ACOES_DO_CHAT, ALVOS, confirmarRegistro, ConfirmacaoSchema, resolverAlvos } from "./registrar.ts";

// Cadastros do chat: o id vem do banco, nunca do modelo, e na dúvida o chat pergunta.

const banco = (tabelas: Record<string, Record<string, string>[]>) => {
  const filtros: [string, string, unknown][] = [];
  const db = {
    from: (tabela: string) => {
      const q: Record<string, unknown> = {
        limit: () => Promise.resolve({ data: tabelas[tabela] ?? [], error: null }),
      };
      for (const m of ["select", "ilike", "eq", "is"]) {
        q[m] = (coluna: string, valor: unknown) => (filtros.push([tabela, coluna, valor]), q);
      }
      return q;
    },
  } as unknown as SupabaseClient;
  return { db, filtros };
};

Deno.test("toda ação do chat sabe achar os seus registros", () => {
  assertEquals(Object.keys(ALVOS).sort(), [...ACOES_DO_CHAT].sort());
});

Deno.test("criar: o nome vira id e id escrito pelo modelo é descartado", async () => {
  const { db } = banco({ obras: [{ id: "o1", nome: "Casa" }] });
  const r = await resolverAlvos(db, "material_criar", { nome: "Cimento", obra_id: "inventado" }, { obra: "casa" });
  assertEquals(r, { ok: true, id: null, dados: { nome: "Cimento", obra_id: "o1" } });
});

Deno.test("editar: a obra só serve para achar; o diário vira o registro editado", async () => {
  const { db, filtros } = banco({ obras: [{ id: "o1", nome: "Casa" }], obra_rdo: [{ id: "d1", data: "2026-12-29" }] });
  const r = await resolverAlvos(
    db,
    "diario_editar",
    { clima: "nublado" },
    { obra: "Casa", data_do_diario: "2026-12-29" }
  );
  assertEquals(r, { ok: true, id: "d1", dados: { clima: "nublado" } });
  assert(filtros.some(([t, c, v]) => t === "obra_rdo" && c === "obra_id" && v === "o1"));
});

Deno.test("nome exato ganha; dois parecidos viram pergunta", async () => {
  const obras = [
    { id: "o1", nome: "Casa" },
    { id: "o2", nome: "Casa de praia" },
  ];
  const exato = await resolverAlvos(banco({ obras }).db, "obra_editar", { status: "concluida" }, { obra: "Casa" });
  assertEquals(exato, { ok: true, id: "o1", dados: { status: "concluida" } });
  const vago = await resolverAlvos(banco({ obras }).db, "obra_editar", { status: "concluida" }, { obra: "cas" });
  assert(!vago.ok && vago.pergunta.includes("Casa de praia"));
});

Deno.test("sem nome ou sem achado, pergunta em vez de adivinhar", async () => {
  const semNome = await resolverAlvos(banco({}).db, "cotacao_criar", { descricao: "Tubo" }, {});
  assertEquals(semNome, { ok: false, pergunta: "Qual é a obra?" });
  const semAchado = await resolverAlvos(banco({}).db, "cotacao_criar", { descricao: "Tubo" }, { obra: "Sumida" });
  assert(!semAchado.ok && semAchado.pergunta.startsWith("Não achei a obra"));
});

const pedido = (agent_type: string) => {
  const q: Record<string, unknown> = { maybeSingle: () => Promise.resolve({ data: { agent_type }, error: null }) };
  for (const m of ["select", "eq"]) q[m] = () => q;
  return q;
};

Deno.test("tarefa: a confirmação vai para o motor de tarefa", async () => {
  let chamada = "";
  const admin = {
    from: () => pedido("mcp_tarefa_edicao"),
    rpc: (nome: string) => ((chamada = nome), Promise.resolve({ data: { status: "executed" }, error: null })),
  } as unknown as SupabaseClient;
  await confirmarRegistro(admin, "u", { runId: "r", aprovar: true });
  assertEquals(chamada, "chat_tarefa_confirmar");
});

Deno.test("tarefa: editar acha pela tarefa, com ou sem o projeto", async () => {
  const { db } = banco({ tarefas: [{ id: "t1", titulo: "Revisar planta" }] });
  const r = await resolverAlvos(db, "tarefa_editar", { responsavel: "Ana" }, { tarefa: "revisar planta" });
  assertEquals(r, { ok: true, id: "t1", dados: { responsavel: "Ana" } });
});

Deno.test("confirmação: formato fechado", () => {
  const ok = { confirmacao: { runId: crypto.randomUUID(), aprovar: true } };
  assert(ConfirmacaoSchema.safeParse(ok).success);
  assert(!ConfirmacaoSchema.safeParse({ ...ok, message: "oi" }).success);
});

Deno.test("confirmação: cada recusa do banco vira um aviso claro", async () => {
  const resposta = (data: unknown, code?: string) =>
    ({
      from: () => pedido("mcp_acao"),
      rpc: () => Promise.resolve({ data, error: code ? { code } : null }),
    }) as unknown as SupabaseClient;
  const c = { runId: "r", aprovar: true };
  assertEquals((await confirmarRegistro(resposta({ status: "executed" }), "u", c)).status, 200);
  assertEquals((await confirmarRegistro(resposta({ status: "limite" }), "u", c)).status, 429);
  assertEquals((await confirmarRegistro(resposta(null, "40001"), "u", c)).status, 409);
  assertEquals((await confirmarRegistro(resposta(null, "42501"), "u", c)).status, 403);
});
