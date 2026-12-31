#!/usr/bin/env node
// SPEC 151: smoke somente em staging. Nunca imprime token, dados de clientes ou resultados.
import assert from "node:assert/strict";

const BASE = "https://rizaklgstyfrwgmdsldf.supabase.co";
// PILAR_MCP_SMOKE_PROPRIO=1 testa pelo endereço próprio em vez do endereço do projeto.
const PROPRIO = process.env.PILAR_MCP_SMOKE_PROPRIO === "1";
const MCP = PROPRIO ? "https://staging.mcp.pilarsoft.com.br" : BASE + "/functions/v1/mcp";
const METADATA = MCP + "/.well-known/oauth-protected-resource";
const ISSUER = BASE + "/auth/v1";
const TOOLS = [
  "buscar_projetos",
  "detalhar_projeto",
  "buscar_propostas",
  "buscar_leads",
  "buscar_clientes",
  "resumo_financeiro",
  "buscar_tarefas_projeto",
  "buscar_disciplinas_projeto",
  "consultar_capacidades",
];

async function request(url, options = {}) {
  return fetch(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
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
  check(
    resource.resource === MCP && resource.authorization_servers?.includes(ISSUER),
    "resource and issuer match staging"
  );
  const discovery = await request(BASE + "/.well-known/oauth-authorization-server/auth/v1");
  check(discovery.status === 200, "OAuth discovery HTTP 200");
  const auth = await discovery.json();
  check(
    auth.issuer === ISSUER && auth.code_challenge_methods_supported?.includes("S256"),
    "OAuth issuer and PKCE S256"
  );
  for (const method of ["GET", "HEAD"]) {
    const response = await request(MCP, { method });
    check(response.status === 401, method + " probe without token gets OAuth challenge");
    check(
      (response.headers.get("www-authenticate") ?? "").includes('resource_metadata="' + METADATA + '"'),
      method + " probe discovers protected resource"
    );
  }
  for (const token of [undefined, "invalid-smoke-token"]) {
    const response = await rpc(call("initialize", { protocolVersion: "2025-11-25" }), token);
    check(response.status === 401, token ? "invalid token rejected" : "missing token rejected");
    const challenge = response.headers.get("www-authenticate") ?? "";
    check(challenge.includes('resource_metadata="' + METADATA + '"'), "OAuth challenge points to resource metadata");
  }
}

const WRITE = "preparar_lancamento_financeiro";
const PROJECT_WRITE = "preparar_status_projeto";
const TASK_WRITE = "preparar_status_tarefa";
const CONFIRM = "confirmar_mudanca";
// Criar e editar tarefa: listadas junto com a mudança de status de tarefa.
const TASK_EDITS = ["preparar_nova_tarefa", "preparar_edicao_tarefa"];
// Listadas quando Leads pode ser autorizado.
const LEAD_TOOLS = ["preparar_novo_lead", "preparar_etapa_lead"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function authenticatedChecks(
  token,
  canViewFinance,
  ownProject,
  foreignProject,
  writeExpected,
  projectExpected = false
) {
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
  check(
    Array.isArray(list?.tools) && TOOLS.every((name) => list.tools.some((tool) => tool.name === name)),
    "nine baseline tools available"
  );
  const capabilities = (await result("tools/call", { name: "consultar_capacidades", arguments: {} }))
    ?.structuredContent;
  // Listed before authorization on purpose: clients keep the list they got when they connected.
  const listed = (area) => ["disponivel", "autorizacao_necessaria"].includes(capabilities?.preparacao?.[area]);
  const write = list.tools.find((tool) => tool.name === WRITE);
  const projectWrite = list.tools.find((tool) => tool.name === PROJECT_WRITE);
  const taskWrite = list.tools.find((tool) => tool.name === TASK_WRITE);
  const confirm = list.tools.find((tool) => tool.name === CONFIRM);
  const taskExpected = process.env.PILAR_MCP_SMOKE_EXPECT_TASK_WRITE === "1" && projectExpected;
  check(!!write === listed("financeiro"), "finance preparation listed as the environment allows");
  check(
    !!projectWrite === listed("projetos") && !!confirm === (listed("projetos") || listed("leads")),
    "project tools listed as allowed"
  );
  check(!!taskWrite === listed("tarefas"), "task preparation listed as the environment allows");
  const leadTools = list.tools.filter((tool) => LEAD_TOOLS.includes(tool.name));
  check(leadTools.length === (listed("leads") ? LEAD_TOOLS.length : 0), "lead tools listed as allowed");
  const taskEdits = list.tools.filter((tool) => TASK_EDITS.includes(tool.name));
  check(taskEdits.length === (taskWrite ? TASK_EDITS.length : 0), "task editing listed with task preparation");
  check(
    list.tools.length ===
      TOOLS.length + [write, projectWrite, taskWrite, confirm, ...taskEdits, ...leadTools].filter(Boolean).length,
    "exact allowed tools advertised"
  );
  check(
    list.tools
      .filter((tool) => ![WRITE, PROJECT_WRITE, TASK_WRITE, CONFIRM, ...TASK_EDITS, ...LEAD_TOOLS].includes(tool.name))
      .every((tool) => tool.annotations?.readOnlyHint === true),
    "baseline tools are read-only"
  );
  check(
    !write ||
      (write.annotations?.readOnlyHint === false &&
        write.annotations?.destructiveHint === false &&
        write.annotations?.idempotentHint === true),
    "write tool is not marked as read-only"
  );
  // Missing required fields: even an enabled tool must never prepare a run here.
  const deniedWrite = await rpc(call("tools/call", { name: WRITE, arguments: {} }), token);
  check(deniedWrite.status === 200, "write negative probe HTTP 200");
  const deniedBody = await deniedWrite.json();
  check(
    deniedBody.jsonrpc === "2.0" &&
      deniedBody.id === 1 &&
      (write ? deniedBody.result?.isError === true : deniedBody.error?.code === -32602),
    "invalid or unauthorized write denied"
  );
  check(
    !projectWrite ||
      (projectWrite.annotations?.readOnlyHint === false && projectWrite.annotations?.idempotentHint === true),
    "project preparation is not marked as read-only"
  );
  check(!taskWrite || taskWrite.annotations?.readOnlyHint === false, "task preparation is not marked as read-only");
  check(
    capabilities?.preparacao?.financeiro === "disponivel" ? writeExpected : !writeExpected,
    "finance authorization matches explicit expectation"
  );
  check(
    capabilities?.preparacao?.projetos === "disponivel" ? projectExpected : !projectExpected,
    "project authorization matches explicit expectation"
  );
  check(
    capabilities?.preparacao?.tarefas === "disponivel" ? taskExpected : !taskExpected,
    "task authorization matches explicit expectation"
  );
  const deniedTask = await rpc(call("tools/call", { name: TASK_WRITE, arguments: {} }), token);
  check(deniedTask.status === 200, "task negative probe HTTP 200");
  const deniedTaskBody = await deniedTask.json();
  check(
    taskWrite ? deniedTaskBody.result?.isError === true : deniedTaskBody.error?.code === -32602,
    "invalid or unauthorized task preparation denied"
  );
  const deniedProject = await rpc(call("tools/call", { name: PROJECT_WRITE, arguments: {} }), token);
  check(deniedProject.status === 200, "project negative probe HTTP 200");
  const deniedProjectBody = await deniedProject.json();
  check(
    projectWrite ? deniedProjectBody.result?.isError === true : deniedProjectBody.error?.code === -32602,
    "invalid or unauthorized project preparation denied"
  );
  if (ownProject && foreignProject) {
    const own = await result("tools/call", {
      name: "detalhar_projeto",
      arguments: { projeto_id: ownProject },
    });
    check(own?.isError !== true && Array.isArray(own?.content), "own fixture project readable");
    const foreign = await result("tools/call", {
      name: "detalhar_projeto",
      arguments: { projeto_id: foreignProject },
    });
    check(foreign?.isError === true && !foreign.structuredContent, "other tenant fixture project denied");
  }
  const projects = await result("tools/call", {
    name: "buscar_projetos",
    arguments: {},
  });
  check(projects?.isError !== true && Array.isArray(projects?.content), "project query succeeds");
  const finance = await result("tools/call", {
    name: "resumo_financeiro",
    arguments: {},
  });
  const data = finance?.structuredContent;
  // Sem confirmar formato e dados reais, não imprime nem presume saldo ou valores.
  // A negação pode ser isError ou um resultado estruturado com mensagem de permissão.
  check(finance?.isError !== true, "financial tool did not fail unexpectedly");
  const denied = data?.sem_acesso === true && typeof data?.mensagem === "string";
  check(
    canViewFinance ? !denied && typeof data?.saldo_realizado === "number" : denied,
    "financial permissions match test profile"
  );
  if (!canViewFinance)
    check(!("receitas" in data) && !("despesas" in data), "no financial amounts returned to restricted profile");
}

async function main() {
  await publicChecks();
  const financeToken = process.env.PILAR_MCP_SMOKE_FINANCE_TOKEN;
  const restrictedToken = process.env.PILAR_MCP_SMOKE_RESTRICTED_TOKEN;
  if (!financeToken && !restrictedToken) {
    if (
      process.env.PILAR_MCP_SMOKE_REQUIRE_AUTH === "1" ||
      process.env.PILAR_MCP_SMOKE_EXPECT_WRITE === "1" ||
      process.env.PILAR_MCP_SMOKE_EXPECT_PROJECT_WRITE === "1" ||
      process.env.PILAR_MCP_SMOKE_SINGLE_ACCOUNT === "1"
    ) {
      throw new assert.AssertionError({
        message: "Authenticated smoke requires two demo OAuth tokens",
      });
    }
    console.info("SKIP authenticated checks: no staging demo OAuth tokens provided.");
    return;
  }
  const projectExpected = process.env.PILAR_MCP_SMOKE_EXPECT_PROJECT_WRITE === "1";
  if (process.env.PILAR_MCP_SMOKE_SINGLE_ACCOUNT === "1") {
    check(!!financeToken && !restrictedToken, "one demo OAuth token provided");
    await authenticatedChecks(
      financeToken,
      process.env.PILAR_MCP_SMOKE_CAN_VIEW_FINANCE !== "0",
      undefined,
      undefined,
      process.env.PILAR_MCP_SMOKE_EXPECT_WRITE === "1",
      projectExpected
    );
    console.info("SKIP cross-tenant and restricted-profile checks: single-account mode.");
    return;
  }
  check(
    !!financeToken && !!restrictedToken && financeToken !== restrictedToken,
    "two different demo OAuth tokens provided"
  );
  const own = process.env.PILAR_MCP_SMOKE_PROJECT_FINANCE;
  const other = process.env.PILAR_MCP_SMOKE_PROJECT_RESTRICTED;
  const writeExpected = process.env.PILAR_MCP_SMOKE_EXPECT_WRITE === "1";
  if (own || other || writeExpected || projectExpected || process.env.PILAR_MCP_SMOKE_REQUIRE_AUTH === "1") {
    check(
      UUID.test(own ?? "") && UUID.test(other ?? "") && own !== other,
      "two different demo project fixtures provided"
    );
  }
  await authenticatedChecks(financeToken, true, own, other, writeExpected, projectExpected);
  await authenticatedChecks(restrictedToken, false, other, own, false);
}

main().catch((error) => {
  // Assertions contain only fixed labels. Never log fetch errors with request details.
  console.error("FAIL " + (error instanceof assert.AssertionError ? error.message : "network or response validation"));
  process.exitCode = 1;
});
