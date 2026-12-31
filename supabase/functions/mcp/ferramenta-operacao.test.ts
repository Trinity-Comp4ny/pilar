import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { executarOperacao, FERRAMENTA_CONVITE, ferramentasOperacao } from "./ferramenta-operacao.ts";

const id = "11111111-1111-4111-8111-111111111111";
const quem = { empresaId: id, usuarioId: id, clientId: id, sessionId: id };

Deno.test("operation tools: follow the announced areas", () => {
  assertEquals(ferramentasOperacao([]).length, 0);
  assertEquals(
    ferramentasOperacao(["clientes"]).map((f) => f.name),
    ["preparar_conversao", "preparar_convite_portal"]
  );
  assertEquals(
    ferramentasOperacao(["novos_projetos"]).map((f) => f.name),
    ["preparar_conversao"]
  );
});

Deno.test("operation tools: refuse an area the app was not granted, without touching the database", async () => {
  const admin = { rpc: () => Promise.reject(new Error("must not be called")) } as never;
  const r = await executarOperacao(admin, quem, ["novos_projetos"], FERRAMENTA_CONVITE.name, {
    cliente_id: id,
    email: "a@b.co",
    chave_requisicao: id,
  });
  assertEquals(r.isError, true);
});
