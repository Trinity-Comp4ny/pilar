import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SCRIPT = resolve("scripts/gerar-firebase-config.mjs");
describe("geração das configurações Firebase", () => {
  // Em 24/12/2026 o firebase.app.json estava sem o noindex da proposta compartilhada:
  // o vercel.json mudou e ninguém regenerou.
  it("os firebase.*.json commitados batem com os vercel.json", () => {
    const dir = mkdtempSync(join(tmpdir(), "pilar-firebase-"));
    try {
      mkdirSync(join(dir, "apps/marketing"), { recursive: true });
      for (const nome of ["vercel.json", "apps/marketing/vercel.json"]) copyFileSync(resolve(nome), join(dir, nome));
      const run = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
      expect(run.status, run.stderr).toBe(0);
      const ler = (caminho: string) => JSON.parse(readFileSync(caminho, "utf8"));
      for (const nome of ["firebase.app.json", "apps/marketing/firebase.marketing.json"]) {
        expect(ler(resolve(nome)), `${nome}: rode node scripts/gerar-firebase-config.mjs .`).toEqual(
          ler(join(dir, nome))
        );
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("não sobrescreve firebase.app.json se a configuração de marketing falhar", () => {
    const dir = mkdtempSync(join(tmpdir(), "pilar-firebase-"));
    try {
      mkdirSync(join(dir, "apps/marketing"), { recursive: true });
      writeFileSync(
        join(dir, "vercel.json"),
        JSON.stringify({
          headers: [{ source: "/(.*)", headers: [] }],
          rewrites: [{ source: "/(.*)", destination: "/index.html" }],
        })
      );
      writeFileSync(join(dir, "firebase.app.json"), "original");
      writeFileSync(join(dir, "apps/marketing/vercel.json"), "{ JSON inválido");
      const run = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
      expect(run.status).not.toBe(0);
      expect(readFileSync(join(dir, "firebase.app.json"), "utf8")).toBe("original");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
