import { session, tabelas } from "./seed.mjs";

export const MOCK_PREFIX = "/__mock";
const CHAVE_SESSAO = "sb-localhost-auth-token";
const MAX_REGISTROS = 1000;

function inteiroNaoNegativo(valor, fallback) {
  if (valor === null || valor === undefined || valor === "") return fallback;
  const n = Number(valor);
  return Number.isSafeInteger(n) && n >= 0 ? n : fallback;
}

/** Subconjunto de paginação usado pelo piloto. Não simula autorização ou filtros. */
function paginar(dados, url, headers) {
  const range = /^([0-9]+)-([0-9]+)$/.exec(String(headers.range ?? ""));
  const inicioRange = range ? inteiroNaoNegativo(range[1], 0) : 0;
  const fimRange = range ? inteiroNaoNegativo(range[2], inicioRange) : undefined;
  const offset = inteiroNaoNegativo(url.searchParams.get("offset"), inicioRange);
  const tamanhoRange = fimRange === undefined ? dados.length : Math.max(0, fimRange - inicioRange + 1);
  const limite = inteiroNaoNegativo(url.searchParams.get("limit"), tamanhoRange);
  const linhas = dados.slice(offset, offset + limite);
  const faixa = linhas.length ? `${offset}-${offset + linhas.length - 1}/${dados.length}` : `*/${dados.length}`;
  return { linhas, faixa };
}

/**
 * Plugin Vite local, com seed fictício. Não valida RLS, triggers ou gravação.
 * Volumes configuráveis: ?leads=N e ?fornecedores=N (padrão 12).
 * Para capturas determinísticas, chame /__mock/__cfg antes de abrir a tela.
 */
export function supabaseMock() {
  let nLeads = 12;
  let nFornecedores = 12;
  return {
    name: "pilar-supabase-mock",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(MOCK_PREFIX, (req, res) => {
        const url = new URL(req.url ?? "/", "http://mock");
        const cors = {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "*",
          "access-control-allow-methods": "*",
          "access-control-expose-headers": "content-range",
          "content-type": "application/json",
        };
        if (req.method === "OPTIONS") {
          res.writeHead(204, cors).end();
          return;
        }
        const send = (status, body, extra = {}) =>
          res.writeHead(status, { ...cors, ...extra }).end(req.method === "HEAD" ? undefined : JSON.stringify(body));

        if (url.pathname === "/__cfg") {
          nLeads = Math.min(MAX_REGISTROS, inteiroNaoNegativo(url.searchParams.get("__leads"), nLeads));
          nFornecedores = Math.min(
            MAX_REGISTROS,
            inteiroNaoNegativo(url.searchParams.get("__fornecedores"), nFornecedores)
          );
          return send(200, { leads: nLeads, fornecedores: nFornecedores });
        }
        if (url.pathname.startsWith("/auth/v1/user")) return send(200, session.user);
        if (url.pathname.startsWith("/auth/v1/")) return send(200, session);
        if (url.pathname.startsWith("/rest/v1/rpc/")) return send(200, null);

        const tabela = url.pathname.split("/").pop() ?? "";
        const dados = tabelas(nLeads, nFornecedores)[tabela] ?? [];
        const unico = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
        if (req.method !== "GET" && req.method !== "HEAD") return send(200, []);
        const { linhas, faixa } = paginar(dados, url, req.headers);
        const headers = { "content-range": faixa };
        if (unico) return linhas.length ? send(200, linhas[0], headers) : send(406, null, headers);
        return send(200, linhas, headers);
      });
    },
    transformIndexHtml() {
      const script = `try{localStorage.setItem(${JSON.stringify(CHAVE_SESSAO)},${JSON.stringify(
        JSON.stringify(session)
      )});var q=new URLSearchParams(location.search),cfg=new URLSearchParams();for(var k of ["leads","fornecedores"]){if(q.has(k))cfg.set("__"+k,q.get(k))}if(cfg.size)fetch("${MOCK_PREFIX}/__cfg?"+cfg.toString())}catch(e){}`;
      return [{ tag: "script", children: script, injectTo: "head-prepend" }];
    },
  };
}
