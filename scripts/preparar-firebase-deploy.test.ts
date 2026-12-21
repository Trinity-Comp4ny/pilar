import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SCRIPT = resolve("scripts/preparar-firebase-deploy.mjs");
const NOINDEX = { key: "X-Robots-Tag", value: "noindex, nofollow" };

interface Regra {
  source: string;
  headers: { key: string; value: string }[];
}

function preparar(alvo: "app" | "marketing", canal: string) {
  const entrada = resolve(alvo === "app" ? "firebase.app.json" : "apps/marketing/firebase.marketing.json");
  const dir = mkdtempSync(join(tmpdir(), "pilar-deploy-"));
  try {
    const run = spawnSync(process.execPath, [SCRIPT, entrada], {
      cwd: dir,
      env: { PATH: process.env.PATH ?? "", SITE_ID: "site-de-teste", CANAL: canal, ALVO: alvo },
      encoding: "utf8",
    });
    expect(run.status, run.stderr).toBe(0);
    const { hosting } = JSON.parse(readFileSync(join(dir, "firebase.json"), "utf8"));
    expect(hosting.site).toBe("site-de-teste");
    return (hosting.headers as Regra[]).find((h) => h.source === "**")?.headers ?? [];
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("preparar-firebase-deploy: noindex fora de produção", () => {
  it.each(["staging", "manual-12", "pr-34"])("põe o header no app do canal %s", (canal) => {
    expect(preparar("app", canal)).toContainEqual(NOINDEX);
  });

  it("não põe o header no app de produção", () => {
    expect(preparar("app", "live").map((h) => h.key)).not.toContain("X-Robots-Tag");
  });

  it.each(["staging", "live"])("não mexe na landing no canal %s", (canal) => {
    expect(preparar("marketing", canal).map((h) => h.key)).not.toContain("X-Robots-Tag");
  });

  it("o HTML do app segue com a meta noindex, a primeira camada", () => {
    expect(readFileSync(resolve("index.html"), "utf8")).toContain('<meta name="robots" content="noindex, nofollow" />');
  });
});
