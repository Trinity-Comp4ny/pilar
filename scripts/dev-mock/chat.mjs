/**
 * Chat dos agentes no ambiente mock: conversas fictícias em memória e respostas em etapas (SSE),
 * no mesmo formato da edge function `ai-chat`. Reiniciar o servidor volta ao começo.
 */
import { EMPRESA, UID } from "./seed.mjs";

const HORA = 3600e3;
const ha = (horas) => new Date(Date.now() - horas * HORA).toISOString();
const meta = (agente, agente_label, fontes) => ({ agente, agente_label, fontes, conferencia: "conferida" });

const RECEBIMENTOS = `Três recebimentos estão atrasados, somando **R$ 71.833**:

| Cliente | Parcela | Valor | Atraso |
| --- | --- | --- | --- |
| Construtora Horizonte | 3 de 6 | R$ 53.333 | 7 dias |
| Clínica Vida | 2 de 4 | R$ 12.500 | 12 dias |
| Residência Lima | 5 de 5 | R$ 6.000 | 3 dias |

A cobrança da **Construtora Horizonte** já está escrita. Falta só você revisar e enviar em [Pendências](/agentes?aba=pendencias).`;

const conversas = [
  ["c1", "Recebimentos atrasados e de quem", 1, null],
  ["c2", "Prazo da Residência Lima", 3, null],
  ["c3", "Lançar despesa de plotagem", 26, null],
  ["c4", "Leads sem retorno em dezembro", 30, null],
  ["c5", "Quem está com mais tarefas esta semana", 80, null],
  ["c6", "Metros quadrados concluídos no ano", 120, null],
  ["c7", "Resumo semanal para a reunião de sócios", 200, ha(5)],
  ["c8", "Impedimentos do Galpão Norte", 420, null],
].map(([id, titulo, horas, fixada_em]) => ({
  id: `00000000-0000-4000-8000-0000000000${id}`,
  empresa_id: EMPRESA,
  user_id: UID,
  titulo,
  fixada_em,
  created_at: ha(horas),
  updated_at: ha(horas),
  ultima_mensagem_em: ha(horas),
}));

const RESPOSTAS = [
  {
    quando: /receb|atrasad.*quem|cobran/i,
    agente: ["financeiro", "Agente Financeiro"],
    fontes: ["recebimentos"],
    texto: RECEBIMENTOS,
  },
  {
    quando: /lead|proposta/i,
    agente: ["comercial", "Agente Comercial"],
    fontes: ["leads"],
    texto:
      "Dois leads passaram da previsão de fechamento:\n\n- **Marina Prado**, casa de campo, previsto para 10/12\n- **Studio Norte**, reforma da loja, previsto para 15/12\n\nO de maior valor é o da Marina. Vale ligar primeiro.",
  },
  {
    quando: /obra|diário|impedimento/i,
    agente: ["obras", "Agente de Obras"],
    fontes: ["tarefas das obras"],
    texto: "A obra **Galpão Norte** tem duas tarefas atrasadas: concretagem da laje e conferência da armadura.",
  },
  {
    quando: /tarefa|quem|pessoa/i,
    agente: ["equipe", "Agente de Equipe"],
    fontes: ["pessoas", "tarefas"],
    texto: "**Ana Souza** está com 9 tarefas abertas nesta semana, contra 5 do Bruno Lima.",
  },
  {
    quando: /./,
    agente: ["projetos", "Agente de Projetos"],
    fontes: ["projetos"],
    texto:
      "Dois projetos pedem atenção:\n\n- **Residência Lima** venceu há 4 dias, com o elétrico em 80%\n- **Clínica Vida** entrega em 6 dias e ainda falta o hidráulico",
  },
];

/** Pedidos que viram rascunho: a tela resume e abre o formulário do app. */
const RASCUNHOS = [
  {
    quando: /lan[çc]ar.*despesa|despesa de/i,
    agente: ["financeiro", "Agente Financeiro"],
    entidade: "despesa",
    campos: {
      descricao: "Plotagem das pranchas",
      valor: 380,
      data_vencimento: "2027-01-08",
      forma_pagamento: "PIX",
      fornecedor_nome: "Papelaria Central",
    },
  },
  {
    quando: /cadastrar.*lead|novo lead/i,
    agente: ["comercial", "Agente Comercial"],
    entidade: "lead",
    campos: { nome: "Marina", sobrenome: "Prado", contato: "11987654321", origem: "Indicação", valor_estimado: 42000 },
  },
];

/** Leitura de comprovante: sempre o mesmo documento fictício. */
const COMPROVANTE = {
  valor: 248.9,
  data: "2026-12-28",
  descricao: "Material de escritório",
  fornecedor_id: null,
  fornecedor_nome: "Papelaria Central",
  forma_pagamento: "PIX",
  pago: true,
  nota_fiscal: null,
  categoria_id: null,
};

/** Resposta sobre o arquivo mandado, tirada do conteúdo que o navegador enviou. */
function sobreOArquivo(message, arquivos) {
  const a = arquivos.findLast((x) => x.formato !== "ausente");
  const agente = ["gestao", "Agente de Gestão"];
  if (!a) return { agente, fontes: [], texto: `Não tenho mais o conteúdo de **${arquivos[0].nome}**. Mande de novo.` };
  if (a.formato === "tabela") {
    const valor = a.colunas.findIndex((_, i) => a.linhas.some((l) => typeof l[i] === "number"));
    if (/som(a|e|ar)|total|quanto/i.test(message) && valor >= 0) {
      const [nome, serve] = /despesa|gasto|sa[ií]da/i.test(message)
        ? ["despesas", (n) => n < 0]
        : /receita|entrada|recebi/i.test(message)
          ? ["receitas", (n) => n > 0]
          : ["linhas", () => true];
      const usadas = a.linhas.filter((l) => typeof l[valor] === "number" && serve(l[valor]));
      const reais = (n) => Math.abs(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
      const itens = usadas.map((l) => `- ${l.find((c) => /[a-z]{3}/i.test(c))}: ${reais(l[valor])}`).join("\n");
      const soma = reais(usadas.reduce((s, l) => s + l[valor], 0));
      const texto = `As ${usadas.length} ${nome} da planilha somam **${soma}**:\n\n${itens}`;
      return { agente: ["financeiro", "Agente Financeiro"], fontes: [a.nome], texto };
    }
    const texto = `A planilha **${a.nome}** tem **${a.total_linhas} linhas**, com as colunas ${a.colunas.join(", ")}.`;
    return { agente, fontes: [a.nome], texto };
  }
  const palavras = message.toLowerCase().match(/[\p{L}]{4,}/gu) ?? [];
  const nota = (l) => palavras.filter((p) => l.toLowerCase().includes(p.slice(0, 5))).length;
  const [linha] = a.texto.split(/\n|(?<=\.)\s+/).sort((x, y) => nota(y) - nota(x) || y.length - x.length);
  return { agente, fontes: [a.nome], texto: `No arquivo **${a.nome}** está escrito:\n\n${linha}` };
}

/** Transcrição de foto ou PDF escaneado: sempre o mesmo recibo fictício. */
const TRANSCRICAO = "RECIBO\nPapelaria Central\nData: 28/12/2026\nTotal: R$ 248,90\nPago com PIX";

const runs = [];

let n = 0;
const mensagens = [];
const gravar = (session_id, role, content, m = null, created_at = new Date().toISOString()) => {
  const id = `00000000-0000-4000-9000-${String(++n).padStart(12, "0")}`;
  mensagens.push({ id, session_id, role, content, meta: m, created_at });
  return id;
};
for (const c of conversas) {
  const r = RESPOSTAS.find((x) => x.quando.test(c.titulo));
  gravar(c.id, "user", `${c.titulo}?`, null, new Date(Date.parse(c.created_at) - 20e3).toISOString());
  gravar(c.id, "assistant", r.texto, meta(...r.agente, r.fontes), c.ultima_mensagem_em);
}

const TABELAS = { chat_sessions: conversas, chat_messages: mensagens, agent_runs: runs };

const filtrar = (lista, params) => {
  let dados = [...lista];
  for (const [col, cond] of params) {
    if (cond.startsWith("eq.")) dados = dados.filter((l) => String(l[col]) === cond.slice(3));
    else if (cond.startsWith("gte.")) dados = dados.filter((l) => l[col] >= cond.slice(4));
  }
  return dados;
};

const corpoDe = (req) =>
  new Promise((ok) => {
    let corpo = "";
    req.on("data", (c) => (corpo += c));
    req.on("end", () => ok(JSON.parse(corpo || "{}")));
  });

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function responder(req, res, cors) {
  const { message, sessionId, agente, arquivos, anexo } = await corpoDe(req);
  let sessao = conversas.find((c) => c.id === sessionId);
  if (!sessao) {
    const agora = new Date().toISOString();
    sessao = {
      ...conversas[0],
      id: `00000000-0000-4000-8000-${String(Date.now()).slice(-12)}`,
      titulo: message.replace(/[?.!]+$/, "").slice(0, 48),
      fixada_em: null,
      created_at: agora,
    };
    conversas.push(sessao);
  }
  gravar(sessao.id, "user", message, anexo ? { arquivo: anexo } : null);
  sessao.ultima_mensagem_em = new Date().toISOString();

  const rascunho = RASCUNHOS.find((x) => x.quando.test(message));
  const r =
    rascunho ??
    (arquivos?.length ? sobreOArquivo(message, arquivos) : null) ??
    RESPOSTAS.find((x) => x.agente[0] === agente) ??
    RESPOSTAS.find((x) => x.quando.test(message));
  let aberto = true;
  res.on("close", () => (aberto = false));
  res.writeHead(200, { ...cors, "content-type": "text/event-stream", "cache-control": "no-cache" });
  const emitir = (evento, dado) => aberto && res.write(`event: ${evento}\ndata: ${JSON.stringify(dado)}\n\n`);

  await espera(900);
  const nome = r.agente[1].replace(/^Agente (de )?/, "");
  const passos = rascunho
    ? ["Preenchendo os campos"]
    : [`Consultando ${r.fontes.join(" e ")}`, "Escrevendo a resposta", "Conferindo os números"];
  for (const texto of [`${nome} assumiu`, ...passos]) {
    emitir("etapa", { texto, agente: r.agente[0], sessionId: sessao.id });
    await espera(1100);
  }
  const saldo = { tokens_plano: 1_840_000, tokens_comprado: 0, tokens_restantes: 1_840_000 };
  if (rascunho) {
    const { entidade, campos } = rascunho;
    const run = { id: `00000000-0000-4000-a000-${String(++n).padStart(12, "0")}`, status: "pending", result: campos };
    runs.push({ ...run, entity_id: null, created_at: new Date().toISOString() });
    const m = meta(...r.agente);
    gravar(sessao.id, "assistant", "", { ...m, draft_run_id: run.id, entity_type: entidade });
    emitir("final", {
      sessionId: sessao.id,
      tipo: "draft",
      runId: run.id,
      entidade,
      campos,
      custoCreditos: 1,
      agentes: [m],
      saldo,
    });
    res.end();
    return;
  }
  for (const pedaco of r.texto.match(/[\s\S]{1,14}/g)) {
    emitir("token", { text: pedaco });
    await espera(25);
  }
  const m = meta(...r.agente, r.fontes);
  const mensagemId = gravar(sessao.id, "assistant", r.texto, m);
  emitir("final", {
    sessionId: sessao.id,
    tipo: "resposta",
    resposta: r.texto,
    mensagemId,
    agentes: [m],
    saldo,
  });
  res.end();
}

/** Atende o que é do chat; devolve `false` para o resto do mock seguir. */
export function atenderChat(req, res, url, cors) {
  if (url.pathname.endsWith("/functions/v1/ai-chat")) {
    void responder(req, res, cors);
    return true;
  }
  if (url.pathname.endsWith("/functions/v1/comprovante-ler")) {
    void corpoDe(req)
      .then(() => espera(2600))
      .then(() => res.writeHead(200, cors).end(JSON.stringify({ lido: COMPROVANTE })));
    return true;
  }
  if (url.pathname.endsWith("/functions/v1/arquivo-ler")) {
    void corpoDe(req)
      .then(() => espera(2600))
      .then(() => res.writeHead(200, cors).end(JSON.stringify({ texto: TRANSCRICAO, cortado: false })));
    return true;
  }
  if (url.pathname.endsWith("/rpc/get_user_empresa_id")) {
    res.writeHead(200, cors).end(JSON.stringify(EMPRESA));
    return true;
  }
  if (/\/rpc\/criar_\w+_agente$/.test(url.pathname)) {
    void corpoDe(req).then(({ p_run_id }) => {
      const run = runs.find((x) => x.id === p_run_id);
      const entidade = /criar_(\w+)_agente$/.exec(url.pathname)[1];
      if (run) Object.assign(run, { status: "executed", entity_id: p_run_id });
      res.writeHead(200, cors).end(JSON.stringify({ [`${entidade}_id`]: p_run_id }));
    });
    return true;
  }
  const lista = TABELAS[/^\/rest\/v1\/(\w+)$/.exec(url.pathname)?.[1]];
  if (!lista) return false;

  const json = (corpo) => res.writeHead(200, cors).end(JSON.stringify(corpo));
  const alvo = filtrar(lista, url.searchParams);
  if (req.method === "PATCH") {
    void corpoDe(req).then((campos) => {
      for (const linha of alvo) Object.assign(linha, campos);
      json([]);
    });
    return true;
  }
  if (req.method === "POST") {
    void corpoDe(req).then((corpo) => {
      const agora = new Date().toISOString();
      const linha = {
        id: crypto.randomUUID(),
        created_at: agora,
        ultima_mensagem_em: agora,
        fixada_em: null,
        ...corpo,
      };
      lista.push(linha);
      const um = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
      res.writeHead(201, cors).end(JSON.stringify(um ? linha : [linha]));
    });
    return true;
  }
  if (req.method === "DELETE") {
    for (const linha of alvo) lista.splice(lista.indexOf(linha), 1);
    json([]);
    return true;
  }
  const [col, sentido] = (url.searchParams.get("order") ?? "created_at.asc").split(".");
  const lado = sentido === "desc" ? -1 : 1;
  const dados = alvo
    .sort((a, b) => lado * String(a[col]).localeCompare(String(b[col])))
    .slice(0, Number(url.searchParams.get("limit")) || undefined);
  json(String(req.headers.accept ?? "").includes("vnd.pgrst.object") ? (dados[0] ?? null) : dados);
  return true;
}
