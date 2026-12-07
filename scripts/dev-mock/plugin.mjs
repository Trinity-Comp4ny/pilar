import { composicoesSinapi, session, tabelas } from "./seed.mjs";

export const MOCK_PREFIX = "/__mock";
const CHAVE_SESSAO = "sb-localhost-auth-token";

/**
 * Plugin Vite que simula o Supabase (auth + PostgREST) no mesmo servidor do app,
 * sem Docker. Só para ver telas ao vivo com dado seed. Não valida RLS, triggers nem
 * gravação: isso é papel dos testes e do CI.
 *
 * Volume de leads: `?leads=N` na URL do app (padrão 12), guardado na sessão do navegador.
 */
export function supabaseMock() {
  let nLeads = 12;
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
          "content-type": "application/json",
        };
        if (req.method === "OPTIONS") {
          res.writeHead(204, cors).end();
          return;
        }
        const n = Number(url.searchParams.get("__leads"));
        if (Number.isFinite(n) && n >= 0 && url.searchParams.has("__leads")) nLeads = n;
        const send = (status, body, extra = {}) =>
          res.writeHead(status, { ...cors, ...extra }).end(JSON.stringify(body));

        if (url.pathname.startsWith("/auth/v1/user")) return send(200, session.user);
        if (url.pathname.startsWith("/auth/v1/")) return send(200, session);
        if (url.pathname.endsWith("/rpc/get_google_agenda_status"))
          return send(200, [{ conectado: true, google_email: "dev@local.test", erro: null, lembrete_minutos: 10, compartilhamento: "ocupado" }]);
        if (url.pathname.endsWith("/rpc/listar_agendas_colegas"))
          return send(200, [
            { usuario_id: "col-ana", nome: "Ana Souza", compartilhamento: "detalhes" },
            { usuario_id: "col-bruno", nome: "Bruno Lima", compartilhamento: "ocupado" },
          ]);
        if (url.pathname.endsWith("/rpc/eventos_agenda_colegas"))
          return send(200, tabelas(nLeads).agenda_colegas ?? []);
        const rpc = url.pathname.split("/rpc/")[1];
        if (rpc === "buscar_composicoes_sinapi") return send(200, composicoesSinapi);
        if (rpc === "get_finance_stats")
          return send(200, { receitas_total: 84000, despesas_total: 52000, receitas_total_geral: 84000, despesas_total_geral: 52000,
            receitas_prev_total: 70000, despesas_prev_total: 50000, a_receber_total: 26000, a_receber_count: 3,
            a_pagar_total: 18000, a_pagar_count: 4, top_receitas: [], top_despesas: [] });
        if (rpc === "get_finance_chart_mensal" || rpc === "get_finance_chart_periodo" || rpc === "get_finance_categorias")
          return send(200, []);
        if (url.pathname.startsWith("/rest/v1/rpc/")) return send(200, null);

        const tabela = url.pathname.split("/").pop() ?? "";
        const dados = tabelas(nLeads)[tabela] ?? [];
        const unico = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
        if (req.method !== "GET" && req.method !== "HEAD") return send(200, []);
        const faixa = { "content-range": `0-${Math.max(dados.length - 1, 0)}/${dados.length}` };
        if (unico) return dados.length ? send(200, dados[0], faixa) : send(406, null, faixa);
        return send(200, dados, faixa);
      });
    },
    transformIndexHtml() {
      // Sessão de mentira antes do app subir: o login do ambiente mock é automático.
      const script = `try{localStorage.setItem(${JSON.stringify(CHAVE_SESSAO)},${JSON.stringify(
        JSON.stringify(session)
      )});var q=new URLSearchParams(location.search).get("leads");if(q!==null)fetch("${MOCK_PREFIX}/__cfg?__leads="+encodeURIComponent(q))}catch(e){}`;
      return [{ tag: "script", children: script, injectTo: "head-prepend" }];
    },
  };
}
