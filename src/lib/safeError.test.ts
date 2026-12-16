import { describe, expect, it } from "vitest";
import { getRawErrorMessage, getRpcErrorMessage, getSafeErrorMessage } from "./safeError";

describe("getRawErrorMessage", () => {
  it("extrai a mensagem de uma instância de Error", () => {
    expect(getRawErrorMessage(new Error("boom"))).toBe("boom");
  });

  it("extrai a mensagem de uma string", () => {
    expect(getRawErrorMessage("deu erro")).toBe("deu erro");
  });

  it("extrai a mensagem de um PostgrestError (objeto plano, não instanceof Error)", () => {
    const postgrestError = { message: "column x does not exist", code: "42703" };
    expect(getRawErrorMessage(postgrestError)).toBe("column x does not exist");
  });

  it("retorna string vazia para erro sem mensagem reconhecível", () => {
    expect(getRawErrorMessage({ code: "42703" })).toBe("");
    expect(getRawErrorMessage(null)).toBe("");
    expect(getRawErrorMessage(undefined)).toBe("");
  });
});

describe("getSafeErrorMessage", () => {
  it("mapeia erro conhecido do Postgrest para mensagem amigável", () => {
    const postgrestError = { message: "violates row-level security policy" };
    expect(getSafeErrorMessage(postgrestError)).toBe("Você não tem permissão para realizar esta ação.");
  });

  it("usa o fallback genérico para erro desconhecido, sem vazar detalhe interno", () => {
    const postgrestError = { message: "relation projetos_rentabilidade_x does not exist" };
    expect(getSafeErrorMessage(postgrestError)).toBe("Ocorreu um erro. Tente novamente.");
  });

  it("traduz a colisão de código de projeto sem vazar o nome da constraint", () => {
    // Exatamente o toast que a VRZ recebeu em produção em 03/09.
    const postgrestError = {
      message: 'duplicate key value violates unique constraint "projetos_unique_empresa_codigo"',
    };
    expect(getSafeErrorMessage(postgrestError)).toBe("Já existe um projeto com esse código.");
  });

  it("explica o bloqueio de valor de contrato em vez do texto cru do banco", () => {
    const postgrestError = { message: "Sem permissão para definir valor de contrato ou margem" };
    expect(getSafeErrorMessage(postgrestError)).toBe(
      "Só quem tem acesso ao Financeiro pode informar valor de contrato ou margem."
    );
  });

  it("SPEC 098: capacidade:projetos/obras tem mensagem própria (fallback do toast global, coexiste com o diálogo de desbloqueio)", () => {
    expect(getSafeErrorMessage({ message: "capacidade:projetos", hint: "2" })).toBe(
      "Limite de projetos ativos atingido."
    );
    expect(getSafeErrorMessage({ message: "capacidade:obras", hint: "1" })).toBe("Limite de obras ativas atingido.");
  });
});

describe("getRpcErrorMessage", () => {
  it("mostra a frase que a função do banco escreveu para o usuário", () => {
    expect(getRpcErrorMessage({ code: "P0001", message: "Informe o seu nome completo" }, "Falhou.")).toBe(
      "Informe o seu nome completo"
    );
  });

  it("esconde erro técnico", () => {
    expect(getRpcErrorMessage({ code: "42703", message: "column x does not exist" }, "Falhou.")).not.toContain(
      "column"
    );
  });
});
