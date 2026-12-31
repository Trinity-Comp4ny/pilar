import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { CABECALHO_ENDERECO, enderecosDaChamada } from "./enderecos.ts";

const PROJETO = "https://ref.supabase.co";
const PROPRIO = "https://staging.mcp.pilarsoft.com.br";
const DO_PROJETO = { recurso: `${PROJETO}/functions/v1/mcp`, servidorDeAutorizacao: `${PROJETO}/auth/v1` };
const vindoDe = (endereco: string) => new Headers({ [CABECALHO_ENDERECO]: endereco });

Deno.test("endereço próprio: anuncia o próprio e mantém o emissor do projeto", () => {
  assertEquals(enderecosDaChamada(vindoDe(PROPRIO), PROJETO, PROPRIO), {
    recurso: PROPRIO,
    servidorDeAutorizacao: `${PROJETO}/auth/v1`,
  });
});

Deno.test("quem conectou pelo endereço do projeto continua nele", () => {
  assertEquals(enderecosDaChamada(new Headers(), PROJETO, PROPRIO), DO_PROJETO);
});

Deno.test("cabeçalho forjado ou ambiente sem endereço próprio: ignora", () => {
  assertEquals(enderecosDaChamada(vindoDe("https://malicioso.example"), PROJETO, PROPRIO), DO_PROJETO);
  assertEquals(enderecosDaChamada(vindoDe(PROPRIO), PROJETO, undefined), DO_PROJETO);
});
