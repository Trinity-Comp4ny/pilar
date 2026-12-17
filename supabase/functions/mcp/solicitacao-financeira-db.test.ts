import { assertEquals, assertRejects } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { dependenciasFinanceiras } from "./solicitacao-financeira-db.ts";
import type { RascunhoFinanceiro } from "./solicitacao-financeira.ts";

const run: RascunhoFinanceiro = {
  empresa_id: "empresa-a",
  created_by: "usuario-a",
  agent_type: "mcp_lancamento_financeiro",
  status: "pending_review",
  entity_type: "receita",
  idempotency_key: "mcp-financeiro:abc",
  input: { origem: "mcp", client_id: "app-a", fingerprint: "a".repeat(64) },
  result: { tipo: "receita", descricao: "Projeto", valor_centavos: 1000, data_vencimento: "2026-12-17" },
};
const linha = { ...run, id: "run-a" };
type Chamada = { url: URL; method: string; body: unknown; authorization: string | null };

function banco(respostas: Array<{ body: unknown; status?: number }>, token: string) {
  const chamadas: Chamada[] = [];
  const db = createClient("https://example.invalid", "anon", {
    global: {
      headers: { Authorization: "Bearer " + token },
      fetch: async (input, init) => {
        const req = new Request(input, init);
        chamadas.push({
          url: new URL(req.url), method: req.method,
          body: req.method === "POST" ? await req.json() : null,
          authorization: req.headers.get("Authorization"),
        });
        const r = respostas.shift();
        if (!r) throw new Error("consulta inesperada");
        return new Response(JSON.stringify(r.body), {
          status: r.status ?? 200, headers: { "Content-Type": "application/json" },
        });
      },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { db, chamadas };
}

Deno.test("consulta projeto com RLS do usuário, empresa e exclusão lógica", async () => {
  const user = banco([{ body: [{ id: "projeto-a", empresa_id: "empresa-a" }] }], "usuario");
  const admin = banco([], "admin");
  assertEquals(await dependenciasFinanceiras(user.db, admin.db).projetoVisivel("projeto-a", "empresa-a"), true);
  const c = user.chamadas[0];
  assertEquals(c.authorization, "Bearer usuario");
  assertEquals(c.url.pathname, "/rest/v1/projetos_safe");
  assertEquals(c.url.searchParams.get("id"), "eq.projeto-a");
  assertEquals(c.url.searchParams.get("empresa_id"), "eq.empresa-a");
  assertEquals(c.url.searchParams.get("deleted_at"), "is.null");
  assertEquals(admin.chamadas.length, 0);
});

Deno.test("insere exclusivamente run pendente, sem criar lançamento", async () => {
  const user = banco([], "usuario");
  const admin = banco([{ body: linha }], "admin");
  const r = await dependenciasFinanceiras(user.db, admin.db).persistirOuEncontrar(run);
  assertEquals(r, { id: "run-a", fingerprint: run.input.fingerprint, status: "pending_review" });
  assertEquals(admin.chamadas.map((c) => [c.method, c.url.pathname]), [["POST", "/rest/v1/agent_runs"]]);
  assertEquals(admin.chamadas[0].body, run);
  assertEquals(user.chamadas.length, 0);
});

Deno.test("conflito busca o run com todos os filtros e não faz upsert", async () => {
  const user = banco([], "usuario");
  const admin = banco([{ body: { code: "23505" }, status: 409 }, { body: [{ ...linha, status: "rejected" }] }], "admin");
  const r = await dependenciasFinanceiras(user.db, admin.db).persistirOuEncontrar(run);
  assertEquals(r.status, "rejected");
  assertEquals(admin.chamadas.map((c) => c.method), ["POST", "GET"]);
  const filtros = admin.chamadas[1].url.searchParams;
  for (const [campo, valor] of Object.entries({
    empresa_id: run.empresa_id, created_by: run.created_by, agent_type: run.agent_type,
    idempotency_key: run.idempotency_key, "input->>client_id": run.input.client_id,
  })) assertEquals(filtros.get(campo), "eq." + valor);
});

Deno.test("conflito sem registro correspondente ou com outro app falha sem vazar dados", async () => {
  for (const body of [[], [{ ...linha, empresa_id: "empresa-b" }], [{ ...linha, input: { ...run.input, client_id: "app-b" } }]]) {
    const user = banco([], "usuario");
    const admin = banco([{ body: { code: "23505" }, status: 409 }, { body }], "admin");
    await assertRejects(() => dependenciasFinanceiras(user.db, admin.db).persistirOuEncontrar(run), Error, "Não foi possível preparar");
  }
});

Deno.test("erro que não é conflito não tenta recuperar registro e não expõe banco", async () => {
  const user = banco([], "usuario");
  const admin = banco([{ body: { code: "42501", message: "dado privado" }, status: 403 }], "admin");
  const e = await assertRejects(() => dependenciasFinanceiras(user.db, admin.db).persistirOuEncontrar(run));
  assertEquals(e.message, "Não foi possível preparar a solicitação financeira. Tente novamente em instantes.");
  assertEquals(admin.chamadas.length, 1);
});
