import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { chamadaRpc, entradaLogin } from "./entrada.ts";

Deno.test("entradaLogin aceita campo e portal", () => {
  assertEquals(entradaLogin({ tipo: "campo", email: " a@b.co ", senha: "x", captcha_token: "t" }), {
    tipo: "campo",
    email: "a@b.co",
    senha: "x",
    token: "t",
  });
  assertEquals(entradaLogin({ tipo: "portal", email: "a@b.co", senha: "x" })?.token, null);
});

Deno.test("entradaLogin rejeita tipo desconhecido e campos vazios", () => {
  assertEquals(entradaLogin({ tipo: "admin", email: "a", senha: "x" }), null);
  assertEquals(entradaLogin({ tipo: "campo", email: " ", senha: "x" }), null);
  assertEquals(entradaLogin({ tipo: "campo", email: "a", senha: "" }), null);
  assertEquals(entradaLogin(null), null);
});

Deno.test("chamadaRpc escolhe a RPC pelo tipo", () => {
  assertEquals(chamadaRpc({ tipo: "portal", email: "a", senha: "b", token: null }).nome, "portal_login");
  assertEquals(chamadaRpc({ tipo: "campo", email: "a", senha: "b", token: null }).nome, "campo_login");
});
