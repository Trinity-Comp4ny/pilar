import { chromium } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
function arg(name, fallback) {
  const index = args.indexOf(name);
  return index === -1 ? fallback : args[index + 1];
}
const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const base = arg("--base", "origin/staging");
const head = arg("--head", "HEAD");
const suite = arg("--suite", "fundacao");
const saida = path.resolve(root, arg("--saida", "docs/design/antes-depois/onda1-" + suite));
if (!["fundacao", "navegacao"].includes(suite)) throw new Error("Suite: fundacao ou navegacao");
const port = 8081;
const local = "http://localhost:" + port;
const git = (...argv) => execFileSync("git", argv, { cwd: root, encoding: "utf8" }).trim();
const baseSha = git("rev-parse", "--verify", base + "^{commit}");
const headSha = git("rev-parse", "--verify", head + "^{commit}");
if (baseSha === headSha) throw new Error("Base e head iguais");
if (!existsSync(path.join(root, "node_modules", "vite", "bin", "vite.js"))) {
  throw new Error("Execute npm ci no checkout antes da captura.");
}

const fixtureRef = arg("--fixture", head);
const fixtureSha = git("rev-parse", "--verify", fixtureRef + "^{commit}");
const mocks = ["scripts/dev-mock/plugin.mjs", "scripts/dev-mock/seed.mjs"].map((file) => ({
  file,
  content: execFileSync("git", ["show", fixtureSha + ":" + file], { cwd: root }),
}));
const tmp = mkdtempSync(path.join(tmpdir(), "pilar-onda1-"));
const browser = await chromium.launch({ headless: true });
const worktrees = [];
const resultados = [];
const pausa = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function conferirPortaLivre() {
  const response = await fetch(local + "/__mock/__cfg", { signal: AbortSignal.timeout(1000) }).catch(() => null);
  if (response) throw new Error("Porta 8081 ocupada. Encerre dev:mock antes de capturar.");
}

async function iniciar(sha, label) {
  await conferirPortaLivre();
  const dir = path.join(tmp, label);
  git("worktree", "add", "--detach", dir, sha);
  worktrees.push(dir);
  symlinkSync(path.join(root, "node_modules"), path.join(dir, "node_modules"), "dir");
  for (const mock of mocks) {
    const destino = path.join(dir, mock.file);
    mkdirSync(path.dirname(destino), { recursive: true });
    writeFileSync(destino, mock.content);
  }

  // Somente o ambiente mock. Nao herdar chaves VITE_ ou dados reais.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("VITE_")));
  env.VITE_SUPABASE_URL = local + "/__mock";
  env.VITE_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_mock";
  let log = "";
  const child = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--config", "vite.mock.config.ts"], {
    cwd: dir,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (data) => { log += data.toString(); });
  child.stderr.on("data", (data) => { log += data.toString(); });

  async function parar() {
    if (child.exitCode !== null) return;
    child.kill("SIGTERM");
    for (let i = 0; i < 30 && child.exitCode === null && child.signalCode === null; i++) await pausa(100);
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  }
  try {
    for (let i = 0; i < 120; i++) {
      if (child.exitCode !== null) break;
      const res = await fetch(local + "/__mock/__cfg", { signal: AbortSignal.timeout(1500) }).catch(() => null);
      if (res?.ok) return { parar };
      await pausa(500);
    }
    throw new Error("Mock nao iniciou: " + log.slice(-6000));
  } catch (error) {
    await parar();
    throw error;
  }
}

async function capturar(cenario) {
  const { width, height, volume, tela, estado } = cenario;
  const config = await fetch(local + "/__mock/__cfg?__leads=12&__fornecedores=" + volume);
  if (!config.ok || (await config.json()).fornecedores !== volume) throw new Error("Seed divergente.");
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  // Capturas nunca requisitam producao, APIs de clientes ou telemetria.
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return url.origin === local || ["data:", "blob:"].includes(url.protocol) ? route.continue() : route.abort();
  });
  try {
    const page = await context.newPage();
    const erros = [];
    page.on("pageerror", (error) => erros.push(error.message));
    await page.goto(local + (tela === "leads" ? "/gestao/leads?v=lista" : "/gestao/fornecedores"), {
      waitUntil: "domcontentloaded",
    });
    const titulo = tela === "leads" ? "Leads" : "Fornecedores";
    await page.getByRole("heading", { name: titulo, exact: true }).waitFor({ timeout: 60000 });
    if (tela === "fornecedores") {
      if (volume > 0) {
        await page.getByText("Fornecedor Seed 01", { exact: true }).first().waitFor({ timeout: 30000 });
      } else {
        await page.getByText("Nenhum fornecedor cadastrado", { exact: true }).waitFor({ timeout: 30000 });
      }
    }
    if (tela === "leads") {
      await page.getByText(/Ana Silva 0/).first().waitFor({ timeout: 30000 });
    }
    if (estado === "cadastro") {
      await page.getByRole("button", { name: "Novo fornecedor", exact: true }).first().click();
      await page.getByRole("dialog", { name: "Novo fornecedor" }).waitFor();
    } else if (estado === "exclusao") {
      await page.getByRole("button", { name: "Mais ações de Fornecedor Seed 01", exact: true }).click();
      await page.getByRole("menuitem", { name: "Excluir", exact: true }).click();
      await page.getByRole("alertdialog").waitFor();
    }
    await page.evaluate(() => document.fonts.ready);
    await pausa(500);
    if (erros.length) throw new Error("Erro de render: " + erros.join("; "));
    const largura = await page.evaluate(() => document.documentElement.scrollWidth);
    if (largura > width + 1) throw new Error("Overflow horizontal da pagina: " + largura + " > " + width);
    return await page.screenshot({ type: "png", animations: "disabled", caret: "hide" });
  } finally {
    await context.close();
  }
}

const cenarios =
  suite === "fundacao"
    ? [
        { tela: "leads", estado: "lista", volume: 12, width: 1440, height: 900 },
        { tela: "leads", estado: "lista", volume: 12, width: 390, height: 844 },
        { tela: "fornecedores", estado: "lista", volume: 0, width: 1440, height: 900 },
        { tela: "fornecedores", estado: "lista", volume: 5, width: 1440, height: 900 },
        { tela: "fornecedores", estado: "lista", volume: 50, width: 1366, height: 768 },
        { tela: "fornecedores", estado: "lista", volume: 500, width: 1280, height: 720 },
        { tela: "fornecedores", estado: "lista", volume: 50, width: 390, height: 844 },
        { tela: "fornecedores", estado: "cadastro", volume: 5, width: 1440, height: 900 },
        { tela: "fornecedores", estado: "cadastro", volume: 5, width: 390, height: 844 },
        { tela: "fornecedores", estado: "exclusao", volume: 5, width: 1440, height: 900 },
      ]
    : [{ tela: "leads", estado: "lista", volume: 12, width: 1440, height: 900 }];

async function lado(sha, label) {
  const server = await iniciar(sha, label);
  try {
    const shots = [];
    for (const cenario of cenarios) shots.push(await capturar(cenario));
    return shots;
  } finally {
    await server.parar();
  }
}

try {
  // Nada é escrito na pasta de evidências até ambos os lados terem sido capturados.
  const antes = await lado(baseSha, "antes");
  const depois = await lado(headSha, "depois");
  mkdirSync(saida, { recursive: true });
  for (let i = 0; i < cenarios.length; i++) {
    const c = cenarios[i];
    const gap = 12;
    const bar = 42;
    const page = await browser.newPage({
      viewport: { width: c.width * 2 + gap, height: c.height + bar },
      deviceScaleFactor: 1,
    });
    try {
      await page.setContent(`<!doctype html><style>body{margin:0;background:#e7e7e7;font:600 17px system-ui;color:#202020}
      main{display:flex;gap:${gap}px}section{width:${c.width}px}header{height:${bar}px;display:flex;align-items:center;padding-left:16px;background:#fff}
      img{display:block;width:${c.width}px;height:${c.height}px}</style><main>
      <section><header>ANTES · ${baseSha.slice(0, 8)}</header><img src="data:image/png;base64,${antes[i].toString("base64")}"></section>
      <section><header>DEPOIS · ${headSha.slice(0, 8)}</header><img src="data:image/png;base64,${depois[i].toString("base64")}"></section></main>`);
      await page.locator("img").evaluateAll((imgs) => Promise.all(imgs.map((img) => img.decode())));
      const nome = [c.tela, c.estado, c.width, c.volume].join("-") + ".jpg";
      await page.screenshot({ path: path.join(saida, nome), type: "jpeg", quality: 90 });
      resultados.push({ ...c, imagem: nome });
    } finally {
      await page.close();
    }
  }
  const manifest = { base: baseSha, head: headSha, fixture: fixtureSha, suite, cenarios: resultados };
  writeFileSync(path.join(saida, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  writeFileSync(
    path.join(saida, "README.md"),
    "# Capturas reais - Onda 1\n\nBase: `" + baseSha + "`\n\nHead: `" + headSha +
      "`\n\nFixture: `" + fixtureSha + "`\n\nSeed ficticio identico; app real em dev:mock. " +
      "Evidencia visual nao valida escrita ou RLS. Revisar os JPGs antes do PR.\n\n" +
      resultados.map((r) => "- " + r.imagem + " (" + r.width + "x" + r.height + ")").join("\n") + "\n"
  );
  process.stdout.write(JSON.stringify(manifest, null, 2) + "\n");
} finally {
  await browser.close();
  for (const dir of worktrees.reverse()) git("worktree", "remove", "--force", dir);
  rmSync(tmp, { recursive: true, force: true });
}
