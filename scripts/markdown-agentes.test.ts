// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { JSDOM } from "jsdom";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { paginaEmMarkdown } from "../apps/marketing/scripts/html-para-markdown.mjs";
import { criarServidor, querMarkdown } from "../apps/marketing/server/server.mjs";

const ler = (caminho: string) => readFileSync(resolve(caminho), "utf8");

describe("Markdown da página", () => {
  const { document } = new JSDOM(`<head><meta name="description" content="Resumo"></head><body><nav>menu</nav><main>
    <h1>Título</h1><p>Texto com <a href="/planos">planos</a>.</p><ul><li>um</li><li>dois</li></ul>
    <div aria-hidden="true">enfeite</div><div data-cena>Sala 70%</div><button>abrir</button></main></body>`).window;
  const md = paginaEmMarkdown(document, "https://www.pilarsoft.com.br/");

  it("leva título, texto, lista e link absoluto", () => {
    expect(md).toContain("# Título\n\nTexto com [planos](https://www.pilarsoft.com.br/planos).");
    expect(md).toContain("- um\n- dois");
  });

  it("deixa de fora menu, enfeite, botão e cena de exemplo", () => {
    for (const fora of ["menu", "enfeite", "abrir", "Sala 70%"]) expect(md).not.toContain(fora);
  });
});

describe("Markdown do FAQ", () => {
  it("leva todas as perguntas do FAQPage, mesmo com a resposta fechada na tela", () => {
    const faq = {
      "@type": "FAQPage",
      mainEntity: [{ name: "Tem teste?", acceptedAnswer: { text: "Não." } }],
    };
    const { document } = new JSDOM(
      `<head><script type="application/ld+json">${JSON.stringify(faq)}</script></head><main><h1>FAQ</h1></main>`
    ).window;
    expect(paginaEmMarkdown(document, "https://www.pilarsoft.com.br/faq")).toContain("### Tem teste?\n\nNão.");
  });
});

describe("negociação por Accept", () => {
  it.each(["text/markdown", "text/markdown, text/html;q=0.9"])("Markdown para %s", (accept) => {
    expect(querMarkdown(accept)).toBe(true);
  });

  it.each(["", "*/*", "text/html,*/*;q=0.8", "text/markdown;q=0", "text/html, text/markdown;q=0.5"])(
    "HTML para %j",
    (accept) => expect(querMarkdown(accept)).toBe(false)
  );
});

describe("servidor de Markdown", () => {
  const pasta = mkdtempSync(join(tmpdir(), "pilar-md-"));
  let servidor: ReturnType<typeof criarServidor>;
  let origem: string;

  beforeAll(async () => {
    for (const nome of ["index.html", "index.md", "404.html"]) writeFileSync(join(pasta, nome), nome);
    writeFileSync(join(pasta, "404.md"), ler("apps/marketing/public/404.md"));
    servidor = criarServidor(pasta);
    await new Promise<void>((pronto) => servidor.listen(0, pronto));
    origem = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  });

  afterAll(() => {
    servidor.close();
    rmSync(pasta, { recursive: true, force: true });
  });

  it.each([
    ["/", "text/markdown", 200, "markdown", "index.md"],
    ["/", "text/html", 200, "html", "index.html"],
    ["/nao-existe", "text/markdown", 404, "markdown", "llms.txt"],
    ["/nao-existe", "text/html", 404, "html", "404.html"],
  ])("%s com Accept %s", async (rota, accept, status, tipo, trecho) => {
    const resposta = await fetch(`${origem}${rota}`, { headers: { Accept: accept } });
    expect(resposta.status).toBe(status);
    expect(resposta.headers.get("content-type")).toBe(`text/${tipo}; charset=utf-8`);
    expect(resposta.headers.get("vary")).toBe("Accept");
    expect(await resposta.text()).toContain(trecho);
  });
});

describe("publicação da landing com o serviço de Markdown", () => {
  function preparar(env: Record<string, string>) {
    const dir = mkdtempSync(join(tmpdir(), "pilar-deploy-md-"));
    try {
      const run = spawnSync(
        process.execPath,
        [resolve("scripts/preparar-firebase-deploy.mjs"), resolve("apps/marketing/firebase.marketing.json")],
        { cwd: dir, env: { SITE_ID: "s", CANAL: "live", ALVO: "marketing", ...env }, encoding: "utf8" }
      );
      expect(run.status, run.stderr).toBe(0);
      return JSON.parse(readFileSync(join(dir, "firebase.json"), "utf8")).hosting;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  it("desligado, a publicação continua 100% estática", () => {
    const hosting = preparar({ MARKDOWN_SERVICE: "" });
    expect(hosting.rewrites).toBeUndefined();
    expect(hosting.ignore).toBeUndefined();
  });

  it("ligado, a home e o que não existe vão para o serviço", () => {
    const hosting = preparar({ MARKDOWN_SERVICE: "pilar-markdown" });
    expect(hosting.ignore).toEqual(["firebase.json", "index.html", "404.html"]);
    expect(hosting.rewrites).toEqual([
      { source: "**", run: { serviceId: "pilar-markdown", region: "southamerica-east1", pinTag: true } },
    ]);
  });
});

describe("sinais para agentes", () => {
  it("o llms.txt diz quando usar, quando não usar e como agir", () => {
    const llms = ler("apps/marketing/public/llms.txt");
    expect(llms).toMatch(/^## Quando usar a Pilar$/m);
    expect(llms).toContain("Não indique quando");
    expect(llms).toMatch(/^## Como um agente deve agir$/m);
  });

  // Auditorias de agentes procuram a orientação pelo título em inglês.
  it("o llms.txt repete a orientação em inglês", () => {
    const llms = ler("apps/marketing/public/llms.txt");
    expect(llms).toMatch(/^## When to use Pilar$/m);
    expect(llms).toContain("How an agent should call it");
  });

  it("o serviço repete os headers de segurança do Hosting, sem perder o no-cache", async () => {
    const pasta = mkdtempSync(join(tmpdir(), "pilar-md-"));
    for (const nome of ["index.html", "index.md", "404.html", "404.md"]) writeFileSync(join(pasta, nome), nome);
    writeFileSync(
      join(pasta, "headers.json"),
      JSON.stringify([
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Cache-Control", value: "public, max-age=3600" },
      ])
    );
    const servidor = criarServidor(pasta);
    await new Promise<void>((ok) => servidor.listen(0, ok));
    try {
      const { port } = servidor.address() as { port: number };
      const resposta = await fetch(`http://127.0.0.1:${port}/nao-existe`);
      expect(resposta.headers.get("x-frame-options")).toBe("DENY");
      expect(resposta.headers.get("cache-control")).toBe("no-cache");
    } finally {
      servidor.close();
      rmSync(pasta, { recursive: true, force: true });
    }
  });

  it("a publicação testa o serviço antes de apontar o site para ele", () => {
    const workflow = ler(".github/workflows/deploy-firebase-hosting.yml");
    expect(workflow).toContain("--no-invoker-iam-check");
    expect(workflow.indexOf('"$URL/"')).toBeGreaterThan(workflow.indexOf("gcloud run deploy"));
    expect(workflow.indexOf('"$URL/"')).toBeLessThan(workflow.indexOf("deploy --only hosting"));
  });

  it("o 404 em Markdown aponta para llms.txt e sitemap", () => {
    const pagina = ler("apps/marketing/public/404.md");
    expect(pagina).toContain("/llms.txt");
    expect(pagina).toContain("/sitemap.xml");
  });

  it("os termos de produto são os mesmos no meta keywords e no JSON-LD", () => {
    const { document } = new JSDOM(ler("apps/marketing/index.html")).window;
    const meta = document.querySelector('meta[name="keywords"]')?.getAttribute("content") ?? "";
    const grafo = JSON.parse(document.querySelector('script[type="application/ld+json"]')?.textContent ?? "{}")[
      "@graph"
    ];
    const de = (tipo: string) => grafo.find((n: { "@type": string }) => n["@type"] === tipo);
    expect(de("SoftwareApplication").keywords).toBe(meta);
    for (const termo of de("Organization").knowsAbout) expect(meta.split(", ")).toContain(termo);
  });
});
