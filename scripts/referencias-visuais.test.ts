import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const WORKFLOW = readFileSync(resolve(".github/workflows/atualizar-referencias-visuais.yml"), "utf8");
// O bloco `run: |` do passo, tirado do próprio workflow para o teste não divergir dele.
const PASSO = WORKFLOW.split("- name: Separar as referências que mudaram")[1]
  .split("run: |\n")[1]
  .split(/\n {6}- /)[0];
const PASTA = "e2e/visual/telas.visual.spec.ts-snapshots";

describe("referências visuais enviadas por cada fatia", () => {
  let repo: string;
  // Sem as variáveis GIT_*: rodando dentro de um hook, elas apontariam para o repo de fora.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")));
  const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, env });
  const png = (nome: string, conteudo: string) => writeFileSync(join(repo, PASTA, nome), conteudo);
  const separar = () => {
    const temp = join(repo, "runner-temp");
    execFileSync("bash", ["-c", PASSO], { cwd: repo, env: { ...env, RUNNER_TEMP: temp } });
    return readdirSync(join(temp, "referencias-mudadas")).sort();
  };

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), "refs-"));
    mkdirSync(join(repo, PASTA), { recursive: true });
    png("igual.png", "a");
    png("regravada.png", "a");
    git("init", "-q");
    git("add", ".");
    git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "base", "--no-gpg-sign");
  });

  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it("leva só a regravada e a nova, nunca a que a fatia não mexeu", () => {
    png("regravada.png", "b");
    png("nova.png", "c");
    expect(separar()).toEqual(["nova.png", "regravada.png"]);
  });

  it("sem mudança, não leva nada", () => {
    expect(separar()).toEqual([]);
  });
});
