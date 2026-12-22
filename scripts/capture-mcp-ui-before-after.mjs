// Screenshot only: dev:mock displays the REAL app components with invented seed data.
// No connection to staging, production, customer accounts or OAuth credentials.
import { chromium } from "@playwright/test";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const root = process.cwd();
const base = "513e317c1d38c99c36620a846daeeb5b10d31589"; // staging when PR work began
const beforeDir = "/tmp/pilar-before-mcp-status";
const dest = resolve(root, "docs/design/antes-depois/mcp-status");
const projectId = "00000000-0000-0000-0000-000000000401";
const run = {
  id: "00000000-0000-0000-0000-000000000777",
  input: { origem: "mcp" },
  result: {
    projeto_id: projectId, status_anterior: "Em andamento", status_destino: "Revisão",
  },
};
const client = { id: "00000000-0000-0000-0000-0000000000c1", name: "Assistente Seed" };

function launch(rootDir) {
  const vite = join(rootDir, "node_modules/vite/bin/vite.js");
  return spawn(process.execPath, [vite, "--config", "vite.mock.config.ts", "--host", "127.0.0.1", "--port", "8081"], {
    cwd: rootDir,
    stdio: ["ignore", "inherit", "inherit"],
    env: { ...process.env, CI: "1" },
  });
}
async function ready() {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch("http://localhost:8081/inicio")).ok) return; } catch { /* startup */ }
    await sleep(350);
  }
  throw new Error("dev:mock did not start");
}
async function capture(browser, baseUrl, width, kind) {
  const height = width === 390 ? 844 : 900;
  const context = await browser.newContext({ viewport: { width: kind === "settings" ? 1440 : width, height }, deviceScaleFactor: 1, reducedMotion: "reduce" });
  const page = await context.newPage();
  // Same simulated user, grants and proposed operation in BOTH Git revisions.
  await page.route(/\/auth\/v1\/[^?]*grants(?:\?|$)/, async route => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify([{client}])
  }));
  await page.route(/\/rest\/v1\/rpc\/mcp_(financeiro|projetos)_permissao(?:\?|$)/, async route => route.fulfill({
    status: 200, contentType: "application/json", body: "false"
  }));
  await page.route(/\/rest\/v1\/agent_runs(?:\?|$)/, async route => {
    if (decodeURIComponent(route.request().url()).includes("agent_type=eq.mcp_projeto_status")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([run]) });
    } else {
      await route.continue();
    }
  });
  await page.goto(baseUrl + (kind === "settings" ? "/inicio" : "/agentes"), { waitUntil: "networkidle" });
  if (kind === "settings") {
    // Vite optimizes lazy imports on the first cold page. Its full reload resets
    // SettingsModalProvider state, so click only after the fake office has settled.
    await page.waitForTimeout(14000);
    let aberto = false;
    for (let tentativa = 0; tentativa < 4 && !aberto; tentativa++) {
      const userMenu = page.getByRole("button", { name: /Menu do usuário/ }).first();
      await userMenu.waitFor({ state: "visible", timeout: 60000 });
      await userMenu.click();
      await page.getByRole("menuitem", { name: /Dev Seed/ }).first().click();
      aberto = await page.getByRole("dialog").first().waitFor({ state: "visible", timeout: 6000 })
        .then(() => true, () => false);
      if (!aberto) await page.waitForTimeout(1800);
    }
    if (!aberto) {
      throw new Error("Settings dialog not open: " + page.url() + " " + (await page.locator("body").innerText()).slice(0,1400));
    }
    // On mobile, keep the same settings open but resize the viewport before capture.
    // Avoid interacting with a hidden bottom nav while the app is transitioning.
    if (width === 390) await page.setViewportSize({ width: 390, height });
    await page.getByRole("button", { name: "Integrações", exact: true }).click();
    await page.getByRole("heading", { name: "Aplicativos de IA conectados" }).waitFor({timeout:20000});
  } else {
    await page.getByRole("button", { name: /Pendências/ }).first().click();
    await page.getByText(/Fila atualizada ao abrir esta aba/).first().waitFor({timeout:15000});
  }
  await page.waitForTimeout(700);
  const shot = await page.screenshot({ animations: "disabled", type: "png" });
  await context.close();
  return shot;
}
async function pair(browser, one, two, width, kind) {
  const height = width === 390 ? 844 : 900;
  const page = await browser.newPage({ viewport: { width: 2 * width, height: height + 44 }, deviceScaleFactor: 1 });
  const img1 = one.toString("base64"), img2 = two.toString("base64");
  const html = '<!doctype html><html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;background:white;font:700 17px Arial,sans-serif}.row{display:flex}.panel{width:' + width + 'px}.cap{height:44px;display:flex;align-items:center;justify-content:center;background:#f4f5f7;border-bottom:1px solid #d4d5d8}img{display:block;width:' + width + 'px;height:' + height + 'px;object-fit:cover}</style><div class="row"><div class="panel"><div class="cap">ANTES</div><img src="data:image/png;base64,'+img1+'"></div><div class="panel"><div class="cap">DEPOIS</div><img src="data:image/png;base64,'+img2+'"></div></div></html>';
  await page.setContent(html);
  const out = await page.screenshot({ animations: "disabled", type: "png" });
  await page.close();
  return out;
}

async function main() {
  execFileSync("git", ["worktree", "add", "--detach", beforeDir, base], { cwd: root, stdio: "inherit" });
  symlinkSync(resolve(root, "node_modules"), join(beforeDir, "node_modules"), "dir");
  const browser = await chromium.launch({ headless: true });
  try {
    const variants = [[1440, "settings"],[390, "settings"],[1440, "agents"],[390, "agents"]];
    const original = new Map(), modified = new Map();
    let server = launch(beforeDir);
    try {
      await ready();
      for (const [width,kind] of variants) original.set(kind+"-"+width, await capture(browser,"http://localhost:8081",width,kind));
    } finally { server.kill("SIGTERM"); await sleep(1200); }
    server = launch(root);
    try {
      await ready();
      for (const [width,kind] of variants) modified.set(kind+"-"+width, await capture(browser,"http://localhost:8081",width,kind));
    } finally { server.kill("SIGTERM"); await sleep(1200); }
    mkdirSync(dest, { recursive: true });
    for (const [width,kind] of variants) {
      const file = join(dest,kind+"-"+width+".png");
      writeFileSync(file, await pair(browser,original.get(kind+"-"+width),modified.get(kind+"-"+width),width,kind));
      console.info("captured "+file);
    }
    writeFileSync(join(dest,"README.md"),"# MCP status consent/review — real components with mock data\n\nCaptured with Playwright from two local Vite servers using \`npm run dev:mock\`; no real customer data or external services. Before SHA: \`"+base+"\`. After branch: \`feat/mcp-project-consent-review-ui\`. Desktop 1440 px and mobile 390 px, same fictional \`dev@local.test\` user, OAuth grant, and proposed change.\n\nFiles: \`settings-1440.png\`, \`settings-390.png\`, \`agents-1440.png\`, \`agents-390.png\` (each has ANTES and DEPOIS in a single image).\n");
  } finally {
    await browser.close();
    execFileSync("git", ["worktree", "remove", "--force", beforeDir], { cwd: root, stdio: "inherit" });
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
