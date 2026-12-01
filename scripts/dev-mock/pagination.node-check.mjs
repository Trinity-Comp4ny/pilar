import assert from "node:assert/strict";
import { test } from "node:test";
import { supabaseMock, MOCK_PREFIX } from "./plugin.mjs";

function montar() {
  let middleware;
  supabaseMock().configureServer({
    middlewares: {
      use(prefix, handler) {
        assert.equal(prefix, MOCK_PREFIX);
        middleware = handler;
      },
    },
  });

  return (url, headers = {}, method = "GET") => {
    let status;
    let responseHeaders;
    let response;
    const res = {
      writeHead(code, h) {
        status = code;
        responseHeaders = h;
        return this;
      },
      end(body) {
        response = body === undefined ? undefined : JSON.parse(body);
      },
    };
    middleware({ url, headers, method }, res);
    return { status, headers: responseHeaders, body: response };
  };
}

test("fornecedores: 500 registros nao geram uma segunda pagina infinita", () => {
  const request = montar();
  assert.deepEqual(request("/__cfg?__fornecedores=500").body, { leads: 12, fornecedores: 500 });
  const first = request("/rest/v1/fornecedores?offset=0&limit=500");
  assert.equal(first.body.length, 500);
  assert.equal(first.headers["content-range"], "0-499/500");
  const second = request("/rest/v1/fornecedores?offset=500&limit=500");
  assert.deepEqual(second.body, []);
  assert.equal(second.headers["content-range"], "*/500");
});

test("fornecedores: paginas distintas e faixa por cabecalho", () => {
  const request = montar();
  request("/__cfg?__fornecedores=50");
  const first = request("/rest/v1/fornecedores?offset=0&limit=5");
  const next = request("/rest/v1/fornecedores", { range: "5-9" });
  assert.equal(next.body.length, 5);
  assert.equal(next.headers["content-range"], "5-9/50");
  assert.equal(new Set([...first.body, ...next.body].map((r) => r.id)).size, 10);
});

test("volumes vazios, invalidos e limitados", () => {
  const request = montar();
  assert.deepEqual(request("/__cfg?__leads=0&__fornecedores=0").body, { leads: 0, fornecedores: 0 });
  assert.deepEqual(request("/rest/v1/fornecedores").body, []);
  assert.deepEqual(request("/__cfg?__leads=-5&__fornecedores=1.5").body, { leads: 0, fornecedores: 0 });
  assert.deepEqual(request("/__cfg?__fornecedores=999999999").body, { leads: 0, fornecedores: 1000 });
});

test("a escrita continua simulada e HEAD nao envia corpo", () => {
  const request = montar();
  const before = request("/rest/v1/fornecedores").body;
  assert.deepEqual(request("/rest/v1/fornecedores", {}, "POST").body, []);
  assert.deepEqual(request("/rest/v1/fornecedores").body, before);
  const head = request("/rest/v1/fornecedores?limit=1", {}, "HEAD");
  assert.equal(head.body, undefined);
  assert.equal(head.headers["content-range"], "0-0/12");
});
