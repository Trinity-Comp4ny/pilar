import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const BASE = {
  CANAL: "live",
  FIREBASE_PROJECT: "pilarsoft-prod",
  SITE_ID: "pilarsoft-app",
  VITE_SUPABASE_URL: "https://vepnsonbnsimqcsfcagm.supabase.co",
  VITE_SUPABASE_PUBLISHABLE_KEY: "chave-publica-de-teste",
};

function rodar(extra: Record<string, string>) {
  return spawnSync(process.execPath, ["scripts/verificar-firebase-ambiente.mjs"], {
    env: { PATH: process.env.PATH ?? "", ...BASE, ...extra },
    encoding: "utf8",
  });
}

describe("verificar-firebase-ambiente: quem pode publicar live", () => {
  it("aceita disparo manual a partir da main", () => {
    const r = rodar({ GITHUB_EVENT_NAME: "workflow_dispatch", GITHUB_REF: "refs/heads/main" });
    expect(r.status).toBe(0);
  });

  it("aceita o CI verde de main", () => {
    const r = rodar({ GITHUB_EVENT_NAME: "workflow_run", GITHUB_REF: "refs/heads/main", CI_HEAD_BRANCH: "main" });
    expect(r.status).toBe(0);
  });

  it("recusa o CI de outra branch", () => {
    const r = rodar({ GITHUB_EVENT_NAME: "workflow_run", GITHUB_REF: "refs/heads/main", CI_HEAD_BRANCH: "staging" });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("não pode ser publicado");
  });

  it("recusa disparo manual fora da main e pull request", () => {
    expect(rodar({ GITHUB_EVENT_NAME: "workflow_dispatch", GITHUB_REF: "refs/heads/feat/x" }).status).not.toBe(0);
    expect(rodar({ GITHUB_EVENT_NAME: "pull_request", GITHUB_REF: "refs/pull/1/merge" }).status).not.toBe(0);
  });

  it("publica só o site a partir de staging, por disparo manual", () => {
    const staging = { GITHUB_REF: "refs/heads/staging" };
    expect(rodar({ ...staging, GITHUB_EVENT_NAME: "workflow_dispatch", ALVO: "marketing" }).status).toBe(0);
    expect(rodar({ ...staging, GITHUB_EVENT_NAME: "workflow_dispatch", ALVO: "app" }).status).not.toBe(0);
    expect(rodar({ ...staging, GITHUB_EVENT_NAME: "push", ALVO: "marketing" }).status).not.toBe(0);
    expect(
      rodar({ GITHUB_EVENT_NAME: "workflow_dispatch", GITHUB_REF: "refs/heads/feat/x", ALVO: "marketing" }).status
    ).not.toBe(0);
  });

  it("recusa Supabase de preview no canal live", () => {
    const r = rodar({
      GITHUB_EVENT_NAME: "workflow_dispatch",
      GITHUB_REF: "refs/heads/main",
      VITE_SUPABASE_URL: "https://rizaklgstyfrwgmdsldf.supabase.co",
    });
    expect(r.status).not.toBe(0);
  });

  it("staging sai do CI de staging, nunca de produção", () => {
    const staging = { CANAL: "staging", VITE_SUPABASE_URL: "https://rizaklgstyfrwgmdsldf.supabase.co" };
    expect(rodar({ ...staging, GITHUB_EVENT_NAME: "push", GITHUB_REF: "refs/heads/staging" }).status).toBe(0);
    expect(rodar({ ...staging, GITHUB_EVENT_NAME: "push", GITHUB_REF: "refs/heads/main" }).status).not.toBe(0);
    expect(rodar({ ...staging, GITHUB_EVENT_NAME: "pull_request", GITHUB_REF: "refs/pull/1/merge" }).status).not.toBe(
      0
    );
    const comProd = { ...staging, VITE_SUPABASE_URL: "https://vepnsonbnsimqcsfcagm.supabase.co" };
    expect(rodar({ ...comProd, GITHUB_EVENT_NAME: "push", GITHUB_REF: "refs/heads/staging" }).status).not.toBe(0);
  });
});
