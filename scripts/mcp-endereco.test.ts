// @vitest-environment node
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarServidor } from "../infra/mcp-endereco/server.mjs";

const PUBLICO = "https://staging.mcp.pilarsoft.com.br";
const subir = (s: Server) =>
  new Promise<string>((ok) => s.listen(0, "127.0.0.1", () => ok(`http://127.0.0.1:${(s.address() as AddressInfo).port}`)));

describe("repasse do endereço próprio do MCP", () => {
  let recebido: { url?: string; metodo?: string; headers: IncomingHttpHeaders; corpo: string };
  let chamadas = 0;
  const funcao = createServer(async (req, res) => {
    chamadas++;
    let corpo = "";
    for await (const parte of req) corpo += parte;
    recebido = { url: req.url, metodo: req.method, headers: req.headers, corpo };
    if (corpo === "lento") return;
    res.writeHead(401, { "WWW-Authenticate": "Bearer x", "Content-Type": "application/json", "sb-interno": "1" });
    res.end('{"error":"unauthorized"}');
  });
  const servidores: Server[] = [funcao];
  let base = "";
  let destino = "";

  beforeAll(async () => {
    destino = (await subir(funcao)) + "/functions/v1/mcp";
    const repasse = criarServidor({ destino, publico: PUBLICO, limiteMs: 300 });
    servidores.push(repasse);
    base = await subir(repasse);
  });
  afterAll(() => servidores.forEach((s) => (s.closeAllConnections(), s.close())));

  it("leva corpo, token e cabeçalhos do MCP, e devolve o desafio de login", async () => {
    const r = await fetch(base, {
      method: "POST",
      headers: { Authorization: "Bearer t", "Mcp-Method": "ping", Cookie: "a=1", "x-pilar-mcp-endereco": "https://x" },
      body: '{"id":1}',
    });
    expect(recebido).toMatchObject({ url: "/functions/v1/mcp", metodo: "POST", corpo: '{"id":1}' });
    expect(recebido.headers).toMatchObject({
      authorization: "Bearer t",
      "mcp-method": "ping",
      "x-pilar-mcp-endereco": PUBLICO,
    });
    expect(recebido.headers.cookie).toBeUndefined();
    expect(r.status).toBe(401);
    expect(r.headers.get("www-authenticate")).toBe("Bearer x");
    expect(r.headers.get("sb-interno")).toBeNull();
    expect(await r.json()).toEqual({ error: "unauthorized" });
  });

  it("leva os metadados e recusa qualquer outro caminho sem chamar o Supabase", async () => {
    await fetch(base + "/.well-known/oauth-protected-resource");
    expect(recebido.url).toBe("/functions/v1/mcp/.well-known/oauth-protected-resource");
    const antes = chamadas;
    for (const c of ["/rest/v1/clientes", "/auth/v1/user", "//outro.example", "/constructor"])
      expect((await fetch(base + c)).status).toBe(404);
    expect(chamadas).toBe(antes);
  });

  it("função lenta ou fora do ar vira 504 ou 502", async () => {
    expect((await fetch(base, { method: "POST", body: "lento" })).status).toBe(504);
    const semDestino = criarServidor({ destino: "http://127.0.0.1:1", publico: PUBLICO });
    servidores.push(semDestino);
    expect((await fetch(await subir(semDestino))).status).toBe(502);
  });
});
