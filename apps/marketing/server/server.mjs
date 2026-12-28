// Negociação de Markdown da landing (acceptmarkdown.com). O Firebase Hosting não escolhe
// arquivo pelo header Accept, então a home e o 404 passam por aqui (Cloud Run). O resto do
// site segue estático no Hosting. Ligar: docs/operations/MARKDOWN_PARA_AGENTES.md.
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

function qualidade(accept, tipo) {
  for (const item of accept.split(",")) {
    const [nome, ...parametros] = item.split(";").map((p) => p.trim().toLowerCase());
    if (nome !== tipo) continue;
    const q = parametros.find((p) => p.startsWith("q="));
    return q ? Number(q.slice(2)) || 0 : 1;
  }
  return 0;
}

/** Markdown só para quem o pede pelo nome: `*\/*` e navegador continuam com HTML. */
export function querMarkdown(accept = "") {
  const md = qualidade(accept, "text/markdown");
  return md > 0 && md >= qualidade(accept, "text/html");
}

export function criarServidor(pasta) {
  const ler = (nome) => readFileSync(join(pasta, nome));
  const home = { html: ler("index.html"), md: ler("index.md") };
  const perdida = { html: ler("404.html"), md: ler("404.md") };
  // Headers de segurança do Hosting (firebase.marketing.json), copiados na publicação.
  const extras = existsSync(join(pasta, "headers.json")) ? JSON.parse(ler("headers.json")) : [];
  const fixos = Object.fromEntries(extras.map((h) => [h.key, h.value]));

  return createServer((req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" });
      return res.end();
    }
    const caminho = (req.url ?? "/").split("?")[0];
    const ehHome = caminho === "/" || caminho === "/index.html";
    const markdown = querMarkdown(req.headers.accept);
    const corpo = (ehHome ? home : perdida)[markdown ? "md" : "html"];
    res.writeHead(ehHome ? 200 : 404, {
      ...fixos,
      "Content-Type": `text/${markdown ? "markdown" : "html"}; charset=utf-8`,
      "Content-Length": corpo.length,
      Vary: "Accept",
      "Cache-Control": "no-cache",
    });
    res.end(req.method === "HEAD" ? undefined : corpo);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pasta = process.argv[2] ?? fileURLToPath(new URL("./site", import.meta.url));
  criarServidor(pasta).listen(Number(process.env.PORT ?? 8080));
}
