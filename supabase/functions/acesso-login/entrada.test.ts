import { describe, expect, it } from "vitest";
import { chamadaRpc, entradaLogin } from "./entrada";

describe("entradaLogin", () => {
  it("aceita campo e portal", () => {
    expect(entradaLogin({ tipo: "campo", email: " a@b.co ", senha: "x", captcha_token: "t" })).toEqual({
      tipo: "campo",
      email: "a@b.co",
      senha: "x",
      token: "t",
    });
    expect(entradaLogin({ tipo: "portal", email: "a@b.co", senha: "x" })?.token).toBeNull();
  });
  it("rejeita tipo desconhecido e campos vazios", () => {
    expect(entradaLogin({ tipo: "admin", email: "a", senha: "x" })).toBeNull();
    expect(entradaLogin({ tipo: "campo", email: " ", senha: "x" })).toBeNull();
    expect(entradaLogin({ tipo: "campo", email: "a", senha: "" })).toBeNull();
    expect(entradaLogin(null)).toBeNull();
  });
  it("escolhe a RPC pelo tipo", () => {
    expect(chamadaRpc({ tipo: "portal", email: "a", senha: "b", token: null }).nome).toBe("portal_login");
    expect(chamadaRpc({ tipo: "campo", email: "a", senha: "b", token: null }).nome).toBe("campo_login");
  });
});
