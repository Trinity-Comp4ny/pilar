#!/usr/bin/env node
// SPEC 151: smoke somente em staging. Nunca imprime token, dados de clientes ou resultados.
import assert from "node:assert/strict";

const BASE = "https://rizaklgstyfrwgmdsldf.supabase.co";
const MCP = BASE + "/functions/v1/mcp";
const METADATA = MCP + "/.well-known/oauth-protected-resource";
const ISSUER = BASE + "/auth/v1";
const TOOLS = [
  "buscar_projetos",
  "detalhar_projeto",
  "buscar_propostas",
  "buscar_leads",
  "buscar_clientes",
  "resumo_financeiro",
];

async function request(url, options = {}) {
  return fetch(url, { ...options, redirect: "error", signal: AbortSignal.timeout(15000) });
}

function call(method, params = {}, id = 1) {
  return { jsonrpc: "2.0", id, method, params };
}

async function rpc(message, token) {
  return request(MCP, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(message),
  });
}

function check(condition, label) {
  // Não usar assert.deepEqual com payload externo: pode imprimir dados pessoais.
  assert.ok(condition, label);
  console.info("OK " + label);
}

async function publicChecks() {
  const metadata = await request(METADATA);
  check(metadata.status === 200, "protected-resource metadata HTTP 200");
  const resource = await metadata.json();
  check(resource.resource === MCP && resource.authorization_servers?.includes(ISSUER), "resource and issuer match staging");
  const discovery = await request(BASE + "/.well-known/oauth-authorization-server/auth/v1");
  check(discovery.status === 200, "OAuth discovery HTTP 200");
  const auth = await discovery.json();
  check(auth.issuer === ISSUER && auth.code_challenge_methods_supported?.includes("S256"), "OAuth issuer and PKCE S256");
  for (const token of [undefined, "invalid-smoke-token"]) {
    const response = await rpc(call("initialize", { protocolVersion: "2025-11-25" }), token);
    check(response.status === 401, token ? "invalid token rejected" : "missing token rejected");
    const challenge = response.headers.get("www-authenticate") ?? "";
    check(challenge.includes('resource_metadata="' + METADATA + '"'), "OAuth challenge points to resource metadata");
  }
}

async function authenticatedChecks(token, canViewFinance) {
  async function result(method, params = {}) {
    const response = await rpc(call(method, params), token);
    check(response.status === 200, method + " HTTP 200");
    const body = await response.json();
    check(body.jsonrpc === "2.0" && body.id === 1 && !body.error, method + " JSON-RPC response");
    return body.result;
  }
  const init = await result("initialize", { protocolVersion: "2025-11-25" });
  check(init?.serverInfo?.name === "pilar" && init?.protocolVersion === "2025-11-25", "initialize negotiates protocol");
  const list = await result("tools/list");
  check(Array.isArray(list?.tools) && TOOLS.every((name) => list.tools.some((tool) => tool.name === name)), "six baseline tools available");
  check(list.tools.length === TOOLS.length, "only baseline tools advertised");
  check(list.tools.every((tool) => tool.annotations?.readOnlyHint === true), "all advertised tools are read-only");
  const projects = await result("tools/call", { name: "buscar_projetos", arguments: {} });
  check(projects?.isError !== true && Array.isArray(projects?.content), "project query succeeds");
  const finance = await result("tools/call", { name: "resumo_financeiro", arguments: {} });
  const data = finance?.structuredContent;
  // Sem confirmar formato e dados reais, não imprime nem presume saldo ou valores.
  // A negação pode ser isError ou um resultado estruturado com mensagem de permissão.
  check(finance?.isError !== true, "financial tool did not fail unexpectedly");
  const denied = data?.sem_acesso === true && typeof data?.mensagem === "string";
  check(canViewFinance ? !denied && typeof data?.saldo_realizado === "number" : denied, "financial permissions match test profile");
  if (!canViewFinance) check(!("receitas" in data) && !("despesas" in data), "no financial amounts returned to restricted profile");
}

async function main() {
  await publicChecks();
  const financeToken = process.env.PILAR_MCP_SMOKE_FINANCE_TOKEN;
  const restrictedToken = process.env.PILAR_MCP_SMOKE_RESTRICTED_TOKEN;
  if (!financeToken && !restrictedToken) {
    if (process.env.PILAR_MCP_SMOKE_REQUIRE_AUTH === "1") {
      throw new assert.AssertionError({ message: "Authenticated smoke requires two demo OAuth tokens" });
    }
    console.info("SKIP authenticated checks: no staging demo OAuth tokens provided.");
    return;
  }
  check(!!financeToken && !!restrictedToken && financeToken !== restrictedToken, "two different demo OAuth tokens provided");
  await authenticatedChecks(financeToken, true);
  await authenticatedChecks(restrictedToken, false);
}

main().catch((error) => {
  // Assertions contain only fixed labels. Never log fetch errors with request details.
  console.error("FAIL " + (error instanceof assert.AssertionError ? error.message : "network or response validation"));
  process.exitCode = 1;
});
