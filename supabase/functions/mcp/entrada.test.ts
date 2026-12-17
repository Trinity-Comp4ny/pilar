import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { lerCorpoMcp, MAX_CORPO_MCP } from "./entrada.ts";

Deno.test("aceita JSON válido e preserva UTF-8", async () => {
  const req = new Request("https://example.test/mcp", { method: "POST", body: '{"texto":"ação"}' });
  assertEquals(await lerCorpoMcp(req), { tipo: "ok", corpo: { texto: "ação" } });
});

Deno.test("recusa corpo acima do limite sem depender de Content-Length", async () => {
  const req = new Request("https://example.test/mcp", { method: "POST", body: "á".repeat(MAX_CORPO_MCP) });
  assertEquals(await lerCorpoMcp(req), { tipo: "grande" });
});

Deno.test("JSON inválido não lança", async () => {
  const req = new Request("https://example.test/mcp", { method: "POST", body: "{" });
  assertEquals(await lerCorpoMcp(req), { tipo: "ok", corpo: null });
});

Deno.test("recusa Content-Length acima do limite antes de ler", async () => {
  const req = new Request("https://example.test/mcp", {
    method: "POST", headers: { "content-length": String(MAX_CORPO_MCP + 1) }, body: "{}",
  });
  assertEquals(await lerCorpoMcp(req), { tipo: "grande" });
});
