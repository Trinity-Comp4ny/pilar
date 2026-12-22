import { describe, expect, it } from "vitest";
// @ts-expect-error módulo .mjs sem tipos
import { caminhoDeSaidaValido, caminhoProibido, classificarRuido, jaCoberta, lerVeredito, sanitizarTexto, selecionar, shortIdValido } from "./lib.mjs";

describe("classificarRuido", () => {
  it.each([
    "TypeError: Failed to fetch",
    "TypeError: Load failed",
    "AuthRetryableFetchError: Failed to fetch",
    "TypeError: Failed to fetch dynamically imported module: https://x/assets/a.js",
    "SupabaseRequestError: POST auth/v1/token → 400 (refresh_token_not_found)",
    "SupabaseRequestError: POST auth/v1/factors/x/verify → 422 (mfa_verification_failed)",
    "Error: Falha ao criar assinatura: Asaas: Transação não autorizada. Verifique os dados",
  ])("%s é ruído", (titulo) => {
    expect(classificarRuido(titulo)).not.toBeNull();
  });

  it.each([
    "SupabaseRequestError: HEAD rest/v1/projetos → 403",
    'Error: new row violates row-level security policy for table "estimativas_obra"',
    "Error: Resend 409: invalid_idempotent_request",
    "TypeError: Cannot read properties of undefined (reading 'default')",
  ])("%s não é ruído", (titulo) => {
    expect(classificarRuido(titulo)).toBeNull();
  });
});

describe("caminhoProibido", () => {
  it.each([".github/workflows/ci.yml", "scripts/sentry-triagem/sentry.mjs", "package.json", "package-lock.json", ".env.local", "vercel.json", ".claude/settings.json"])(
    "barra %s",
    (c) => expect(caminhoProibido(c)).toBe(true),
  );
  it.each(["src/pages/obras/Obra.tsx", "supabase/functions/_shared/email/client.ts", "supabase/migrations/20261113_x.sql"])("libera %s", (c) =>
    expect(caminhoProibido(c)).toBe(false),
  );
});

describe("sanitizarTexto", () => {
  it("tira controle e corta", () => {
    expect(sanitizarTexto("a\u0000b\n\nc")).toBe("ab c");
    expect(sanitizarTexto("x".repeat(500), 10)).toBe(`${"x".repeat(10)}…`);
  });
});

describe("lerVeredito", () => {
  it("aceita corrigir completo", () => {
    const v = lerVeredito(JSON.stringify({ acao: "corrigir", motivo: "RLS faltando", titulo_pr: "fix(obras): allow update" }));
    expect(v.acao).toBe("corrigir");
  });
  it("rejeita ação desconhecida, JSON ruim e corrigir sem título", () => {
    expect(() => lerVeredito("{")).toThrow();
    expect(() => lerVeredito(JSON.stringify({ acao: "apagar", motivo: "x" }))).toThrow(/acao/);
    expect(() => lerVeredito(JSON.stringify({ acao: "corrigir", motivo: "x" }))).toThrow(/titulo_pr/);
  });
});

describe("selecionar", () => {
  const mk = (shortId: string, title: string, userCount = 0, count = 1) => ({ shortId, title, userCount, count });
  it("separa ruído, pula tratadas, ordena por usuários e limita", () => {
    const r = selecionar(
      [mk("A", "TypeError: Failed to fetch"), mk("B", "Erro B", 1, 5), mk("C", "Erro C", 9, 2), mk("D", "Erro D", 0, 50), mk("E", "Erro E", 3, 1)],
      { jaTratadas: new Set(["E"]), max: 2 },
    );
    expect(r.ruido.map((x: { issue: { shortId: string } }) => x.issue.shortId)).toEqual(["A"]);
    expect(r.candidatas.map((x: { shortId: string }) => x.shortId)).toEqual(["C", "B"]);
  });
});

describe("validações de entrada", () => {
  it("shortId só no formato do Sentry", () => {
    expect(shortIdValido("PILAR-1T")).toBe(true);
    expect(shortIdValido("PILAR-1T\nids=[]")).toBe(false);
    expect(shortIdValido("../x")).toBe(false);
  });
  it("saída só dentro de .sentry-triagem/", () => {
    expect(caminhoDeSaidaValido(".sentry-triagem/issue.md")).toBe(true);
    expect(caminhoDeSaidaValido("/etc/passwd")).toBe(false);
    expect(caminhoDeSaidaValido(".sentry-triagem/../x")).toBe(false);
  });
  it("Script error só quando é o título inteiro", () => {
    expect(classificarRuido("Script error.")).not.toBeNull();
    expect(classificarRuido("Erro real: Script error em checkout")).toBeNull();
  });
});

describe("jaCoberta", () => {
  const issue = (lastSeen: string, substatus = "ongoing") => ({ shortId: "PILAR-7", lastSeen, substatus });
  const fechado = { tipo: "pr", title: "fix(x): y (PILAR-7)", state: "MERGED", closedAt: "2026-12-01T00:00:00Z", mergedAt: "2026-12-01T00:00:00Z" };

  it("item aberto cobre", () => {
    expect(jaCoberta(issue("2026-12-20T00:00:00Z", "regressed"), [{ tipo: "issue", title: "[Sentry PILAR-7] x", state: "OPEN" }])).toBe(true);
  });
  it("código parecido ou palavra solta no título não cobre", () => {
    const aberto = (title: string) => [{ tipo: "pr", title, state: "OPEN" }];
    expect(jaCoberta(issue("2026-12-20T00:00:00Z"), aberto("fix: a (PILAR-7X)"))).toBe(false);
    expect(jaCoberta(issue("2026-12-20T00:00:00Z"), aberto("feat: Pilar em 7 passos"))).toBe(false);
  });
  it("mergeado cobre na carência e deixa de cobrir se o erro continua depois", () => {
    expect(jaCoberta(issue("2026-12-05T00:00:00Z"), [fechado])).toBe(true);
    expect(jaCoberta(issue("2026-12-15T00:00:00Z"), [fechado])).toBe(false);
  });
  it("regressão não espera a carência", () => {
    expect(jaCoberta(issue("2026-12-02T00:00:00Z", "regressed"), [fechado])).toBe(false);
  });
  it("PR recusado (fechado sem merge) cobre sempre", () => {
    expect(jaCoberta(issue("2026-12-20T00:00:00Z", "regressed"), [{ ...fechado, state: "CLOSED", mergedAt: null }])).toBe(true);
  });
});
