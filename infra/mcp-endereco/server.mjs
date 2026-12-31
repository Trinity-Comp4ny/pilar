// Endereço próprio do conector MCP (SPEC 151): recebe em staging.mcp.pilarsoft.com.br ou
// mcp.pilarsoft.com.br e repassa para a Edge Function `mcp` do MESMO ambiente. Não guarda,
// não registra e não interpreta nada: quem autentica é a função. Só dois caminhos existem,
// para isto não virar porta de entrada para o resto do Supabase.
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";

const METADADOS = "/.well-known/oauth-protected-resource";
const CAMINHOS = { "/": "", [METADADOS]: METADADOS };
const DA_PERGUNTA = [
  "authorization",
  "content-type",
  "accept",
  "user-agent",
  "origin",
  "access-control-request-method",
  "access-control-request-headers",
];
const DA_RESPOSTA = ["content-type", "cache-control", "www-authenticate", "allow", "retry-after", "x-content-type-options"];
const LIMITE_MS = 55_000; // o Firebase Hosting corta em 60 s

const passa = (nome, lista, prefixo) => lista.includes(nome) || nome.startsWith(prefixo);

function responderErro(res, status, erro) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify({ error: erro }));
}

/** `destino`: a função no Supabase. `publico`: o endereço que a pessoa cola no app de IA. */
export function criarServidor({ destino, publico, limiteMs = LIMITE_MS }) {
  return createServer(async (req, res) => {
    const caminho = CAMINHOS[(req.url ?? "/").split("?")[0]];
    if (caminho === undefined) return responderErro(res, 404, "not_found");

    const headers = Object.fromEntries(Object.entries(req.headers).filter(([n]) => passa(n, DA_PERGUNTA, "mcp-")));
    headers["x-pilar-mcp-endereco"] = publico;
    const temCorpo = req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS";
    try {
      const r = await fetch(destino + caminho, {
        method: req.method,
        headers,
        body: temCorpo ? Readable.toWeb(req) : undefined,
        duplex: "half",
        redirect: "manual",
        signal: AbortSignal.timeout(limiteMs),
      });
      const saida = [...r.headers].filter(
        ([n]) => passa(n, DA_RESPOSTA, "mcp-") || n.startsWith("access-control-") || n.startsWith("x-ratelimit-")
      );
      res.writeHead(r.status, Object.fromEntries(saida));
      if (r.body) await pipeline(Readable.fromWeb(r.body), res);
      else res.end();
    } catch (e) {
      if (res.headersSent) return res.destroy();
      responderErro(res, e?.name === "TimeoutError" ? 504 : 502, "upstream_unavailable");
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { MCP_DESTINO, MCP_PUBLIC_URL, PORT } = process.env;
  if (!MCP_DESTINO || !MCP_PUBLIC_URL) throw new Error("Defina MCP_DESTINO e MCP_PUBLIC_URL.");
  criarServidor({ destino: MCP_DESTINO, publico: MCP_PUBLIC_URL }).listen(Number(PORT ?? 8080));
}
