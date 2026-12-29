import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { executarCadastro, ferramentasCadastro, NOME_PREPARAR } from "./ferramenta-cadastro.ts";

const id = "11111111-1111-4111-8111-111111111111";
const quem = { empresaId: id, usuarioId: id, clientId: id, sessionId: id };

Deno.test("record tools: list only the actions of announced domains", () => {
  assertEquals(ferramentasCadastro([]).length, 0);
  const [preparar] = ferramentasCadastro(["clientes"]);
  const acao = (preparar.inputSchema as { properties: { acao: { enum: string[] } } }).properties.acao;
  assertEquals(acao.enum, ["cliente_criar", "cliente_editar"]);
});

Deno.test("record tools: refuse a domain the app was not granted, without touching the database", async () => {
  const admin = { rpc: () => Promise.reject(new Error("must not be called")) } as never;
  const r = await executarCadastro(admin, quem, ["clientes"], NOME_PREPARAR, {
    acao: "proposta_criar",
    dados: { titulo: "x", tipo: "projeto" },
    chave_requisicao: id,
  });
  assertEquals(r.isError, true);
});
