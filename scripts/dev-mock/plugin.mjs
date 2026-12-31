import { readFileSync } from "node:fs";
import { atenderChat } from "./chat.mjs";
import {
  agentesRpcs,
  metasRpcs,
  composicoesSinapi,
  resumoSemanal,
  session,
  tabelas,
  passaporteNoPortal,
  plantaDaObra,
  portalRpcs,
  usoDosCadastros,
  visaoFinanceira,
} from "./seed.mjs";

const COM_ANEXO = ["lc10", "lc11", "lc12"];

/** Lista e totais de Lançamentos com o filtro de tipo e período, como as RPCs fazem no banco. */
function lancamentosRpc(rpc, args, todos) {
  const pago = (l) => l.status === "Recebido" || l.status === "Pago";
  const itens = todos.filter(
    (l) =>
      l.descricao &&
      (!args.p_tipo || args.p_tipo === "todos" || l.tipo === args.p_tipo) &&
      (!args.p_from || l.data_vencimento >= args.p_from) &&
      (!args.p_to || l.data_vencimento <= args.p_to) &&
      (args.p_anexo !== "sem" || !COM_ANEXO.includes(l.id))
  );
  if (rpc === "get_lancamentos_pagina") {
    const sinal = args.p_sort_dir === "asc" ? 1 : -1;
    return args.p_offset ? [] : itens.sort((a, b) => sinal * a.data_vencimento.localeCompare(b.data_vencimento));
  }
  const soma = (tipo, quitado) =>
    itens.filter((l) => l.tipo === tipo && pago(l) === quitado).reduce((t, l) => t + l.valor, 0);
  return {
    total_count: itens.length,
    recebido: soma("receita", true),
    a_receber: soma("receita", false),
    pago: soma("despesa", true),
    a_pagar: soma("despesa", false),
  };
}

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

        if (atenderChat(req, res, url, cors)) return;
        if (url.pathname.startsWith("/auth/v1/user")) return send(200, session.user);
        if (url.pathname.startsWith("/auth/v1/")) return send(200, session);
        if (url.pathname.endsWith("/rpc/get_google_agenda_status"))
          return send(200, [
            {
              conectado: true,
              google_email: "dev@local.test",
              erro: null,
              lembrete_minutos: 10,
              compartilhamento: "ocupado",
            },
          ]);
        if (url.pathname.endsWith("/rpc/listar_agendas_colegas"))
          return send(200, [
            { usuario_id: "col-ana", nome: "Ana Souza", compartilhamento: "detalhes" },
            { usuario_id: "col-bruno", nome: "Bruno Lima", compartilhamento: "ocupado" },
          ]);
        if (url.pathname.endsWith("/rpc/eventos_agenda_colegas"))
          return send(200, tabelas(nLeads).agenda_colegas ?? []);
        const rpc = url.pathname.split("/rpc/")[1];
        if (rpc === "projeto_monitoramento_status") {
          // Uma fonte em dia (dp1) e uma com falha (dp2), para a tela mostrar os dois estados.
          let corpo = "";
          req.on("data", (c) => (corpo += c));
          req.on("end", () => {
            const falhou = corpo.includes('"dp2"');
            send(200, {
              ativo: true,
              baseline_pronto: true,
              ultima_ok: new Date(Date.now() - (falhou ? 26 : 0.3) * 3600e3).toISOString(),
              ultimo_estado: falhou ? "erro" : "ok",
            });
          });
          return;
        }
        if (rpc === "cadastros_financeiros_uso") return send(200, usoDosCadastros);
        if (rpc === "buscar_composicoes_sinapi") return send(200, composicoesSinapi);
        // Painel do Início: o mesmo exemplo que o app usa na prévia dos indicadores.
        if (rpc === "get_painel_gestao" || rpc === "get_painel_extra") {
          server.ssrLoadModule("/src/pages/inicio/painel/exemplo.ts").then(
            ({ DADOS_EXEMPLO: { extra, ...painel } }) => send(200, rpc === "get_painel_extra" ? extra : painel),
            (e) => send(500, { message: String(e) })
          );
          return;
        }
        if (rpc === "get_lancamentos_pagina" || rpc === "get_lancamentos_resumo") {
          let corpo = "";
          req.on("data", (c) => (corpo += c));
          req.on("end", () => send(200, lancamentosRpc(rpc, JSON.parse(corpo || "{}"), tabelas(nLeads).lancamentos)));
          return;
        }
        if (rpc === "get_lancamentos_com_anexo") return send(200, COM_ANEXO);
        if (rpc === "get_resumo_semanal") return send(200, resumoSemanal);
        if (rpc?.startsWith("get_finance_") || rpc === "financeiro_visao") {
          let corpo = "";
          req.on("data", (c) => (corpo += c));
          req.on("end", () => send(200, visaoFinanceira(rpc, JSON.parse(corpo || "{}"))));
          return;
        }
        if (rpc === "listar_clientes_paginado") {
          // Aplica os filtros que a tela manda (o servidor real faz isso no Postgres).
          let corpo = "";
          req.on("data", (c) => (corpo += c));
          req.on("end", () => {
            const f = JSON.parse(corpo || "{}");
            const t = tabelas(nLeads);
            const contas = new Set((t.cliente_portal_accounts ?? []).map((a) => a.cliente_id));
            const comProjeto = new Set((t.projetos_safe ?? []).map((x) => x.cliente_id));
            const busca = String(f.p_search ?? "").toLowerCase();
            const lista = t.clientes_lista.filter(
              (c) =>
                (!f.p_origem || c.origem === f.p_origem) &&
                (!f.p_tipo_pessoa || c.tipo_pessoa === f.p_tipo_pessoa) &&
                (f.p_tem_portal == null || contas.has(c.id) === f.p_tem_portal) &&
                (f.p_com_projeto == null || comProjeto.has(c.id) === f.p_com_projeto) &&
                (!busca || `${c.nome} ${c.email} ${c.cpf_cnpj}`.toLowerCase().includes(busca))
            );
            send(
              200,
              lista.map((c) => ({ ...c, total_count: lista.length }))
            );
          });
          return;
        }
        if (rpc === "obra_passaporte_situacao")
          return send(200, [
            {
              no_portal: true,
              enviado_em: "2026-12-18T19:00:00Z",
              mudou: true,
              planta_lida_em: null,
              vista_em: "2026-12-19T12:00:00Z",
              vista_por_nome: "Helena Prado",
            },
          ]);
        if (rpc === "portal_passaporte_obra") {
          let corpo = "";
          req.on("data", (c) => (corpo += c));
          req.on("end", () => send(200, passaporteNoPortal(JSON.parse(corpo || "{}").p_com_planta)));
          return;
        }
        if (url.pathname.endsWith("/functions/v1/portal-obra-fotos")) {
          const fotos = passaporteNoPortal(false).conteudo.fotos.map((f) => f.path);
          return send(200, {
            fotos: [],
            registro_fotos: [],
            passaporte_fotos: [...new Set(fotos)].map((path) => ({
              path,
              signed_url: `${MOCK_PREFIX}/storage/v1/foto/${path}`,
            })),
          });
        }
        if (rpc === "listar_origens_clientes")
          return send(200, [{ origem: "indicação" }, { origem: "site" }, { origem: "Instagram" }]);
        if (url.pathname.endsWith("/functions/v1/projeto-perguntar")) {
          return send(200, {
            resposta:
              "O traçado do tubo de queda ainda está em correção. Beatriz ficou de rever, porque ele cruza a viga V12 no 2º pavimento.",
            citacoes: [
              {
                tipo: "ata",
                id: "ata8",
                titulo: "Compatibilização, semana 50",
                data: "2026-12-15",
                obsoleta: false,
                trecho: "O tubo de queda do Banheiro 2 cruza a viga V12. Beatriz vai rever o traçado.",
              },
              {
                tipo: "apontamento",
                id: "ap5",
                titulo: "AP-005",
                data: "2026-12-10",
                obsoleta: false,
                trecho: "Shaft hidráulico cruza a viga V12. Situação: em correção.",
              },
            ],
            consultadas: 18,
            total: 18,
          });
        }
        if (url.pathname.endsWith("/functions/v1/proposta-rascunho")) {
          return send(200, {
            local: null,
            area_m2: null,
            itens: [
              {
                nome: "Elétrico",
                entregaveis: ["Levantamento do quadro geral"],
                trecho: "O quadro geral tem 30 anos.",
              },
              { nome: "Levantamento", entregaveis: [], trecho: "pediu visita antes do orçamento" },
            ],
            perguntas: ["Quais ambientes do 2º andar entram na reforma?", "Já existe projeto aprovado do prédio?"],
          });
        }
        if (url.pathname.endsWith("/functions/v1/proposta-link")) {
          // Página pública da proposta (link compartilhado): dado fixo para os prints.
          let corpo = "";
          req.on("data", (c) => (corpo += c));
          req.on("end", () => {
            const { acao } = JSON.parse(corpo || "{}");
            const aceita = acao === "aceitar";
            send(200, {
              empresa: "Escritório Seed",
              numero: 1,
              pdf: "https://example.test/proposta-v1.pdf",
              estado: aceita ? "aceita" : "disponivel",
              aceita_em: aceita ? "2026-12-15T12:00:00Z" : null,
              titulo: "Retrofit do 3º andar",
              codigo: "PRP-12",
              cliente: "Construtora Seed",
              valor: 48000,
              validade: "2026-12-30",
              prazo_dias: 75,
              condicoes_pagamento: "",
              disciplinas: tabelas(nLeads).proposta_disciplinas.map((d) => ({
                disciplina: d.disciplina,
                entregaveis: d.entregaveis,
                prazo_dias: d.prazo_dias,
                revisoes: d.revisoes_incluidas,
                valor: d.valor_venda,
                parcela_pct: 10,
              })),
              ajuste_pedido_em: null,
            });
          });
          return;
        }
        // Portal do cliente: sessão, projeto e aditivos (token qualquer no sessionStorage).
        if (rpc in agentesRpcs) return send(200, agentesRpcs[rpc]);
        // "Ver como o cliente" (SPEC 200): a sessão da prévia se declara.
        if (rpc === "portal_verify_session") {
          let corpo = "";
          req.on("data", (c) => (corpo += c));
          req.on("end", () => send(200, { ...portalRpcs[rpc], previa: corpo.includes('"previa"') }));
          return;
        }
        if (rpc === "rpc_fornecedor_entregas") {
          let corpo = "";
          req.on("data", (c) => (corpo += c));
          req.on("end", () => {
            const alvo = JSON.parse(corpo || "{}").p_fornecedor_id;
            send(200, alvo ? portalRpcs[rpc].filter((e) => e.fornecedor_id === alvo) : portalRpcs[rpc]);
          });
          return;
        }
        if (rpc in metasRpcs) return send(200, metasRpcs[rpc]);
        if (rpc in portalRpcs) return send(200, portalRpcs[rpc]);
        if (url.pathname.startsWith("/rest/v1/rpc/")) return send(200, null);

        if (url.pathname.endsWith("/planta.json")) return send(200, plantaDaObra);
        // Fotos da obra: o endereço assinado aponta para os desenhos de scripts/dev-mock/fotos.
        if (url.pathname === "/storage/v1/object/sign/obra-campo") {
          let corpo = "";
          req.on("data", (c) => (corpo += c));
          req.on("end", () =>
            send(
              200,
              JSON.parse(corpo || "{}").paths.map((path) => ({ path, signedURL: `/foto/${path}`, error: null }))
            )
          );
          return;
        }
        const foto = /^\/storage\/v1\/foto\/([\w-]+\.jpg)$/.exec(url.pathname);
        if (foto) {
          res.writeHead(200, { ...cors, "content-type": "image/jpeg" });
          return res.end(readFileSync(new URL(`./fotos/${foto[1]}`, import.meta.url)));
        }
        const tabela = url.pathname.split("/").pop() ?? "";
        let dados = tabelas(nLeads)[tabela] ?? [];
        // Filtros simples do PostgREST (col=eq.valor, col=in.(a,b)) para a tela achar a linha certa.
        for (const [col, cond] of url.searchParams) {
          if (col.includes(".")) continue;
          if (cond.startsWith("eq.")) dados = dados.filter((l) => String(l[col]) === cond.slice(3));
          else if (cond === "not.is.null") dados = dados.filter((l) => l[col] !== null);
          else if (cond.startsWith("in.(")) {
            const vals = cond
              .slice(4, -1)
              .split(",")
              .map((v) => v.replace(/^"|"$/g, ""));
            dados = dados.filter((l) => vals.includes(String(l[col])));
          }
          // Só em lançamentos: as outras telas do mock contam com a lista inteira.
          if (tabela !== "lancamentos") continue;
          if (cond.startsWith("lte.")) dados = dados.filter((l) => l[col] <= cond.slice(4));
          else if (cond.startsWith("lt.")) dados = dados.filter((l) => l[col] < cond.slice(3));
          else if (cond === "is.null") dados = dados.filter((l) => l[col] == null);
        }
        const total = dados.length;
        if (tabela === "lancamentos") {
          const [col, sentido] = (url.searchParams.get("order") ?? "").split(",")[0].split(".");
          if (col) {
            const lado = sentido === "desc" ? -1 : 1;
            dados = [...dados].sort((a, b) => lado * String(a[col] ?? "").localeCompare(String(b[col] ?? "")));
          }
          const limite = Number(url.searchParams.get("limit"));
          if (limite) dados = dados.slice(0, limite);
        }
        const unico = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
        if (req.method !== "GET" && req.method !== "HEAD") return send(200, []);
        const faixa = { "content-range": `0-${Math.max(dados.length - 1, 0)}/${total}` };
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
