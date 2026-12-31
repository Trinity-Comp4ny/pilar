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

const TABELAS = { chat_sessions: conversas, chat_messages: mensagens };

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
  const { message, sessionId, agente } = await corpoDe(req);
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
  gravar(sessao.id, "user", message);
  sessao.ultima_mensagem_em = new Date().toISOString();

  const r = RESPOSTAS.find((x) => x.agente[0] === agente) ?? RESPOSTAS.find((x) => x.quando.test(message));
  let aberto = true;
  res.on("close", () => (aberto = false));
  res.writeHead(200, { ...cors, "content-type": "text/event-stream", "cache-control": "no-cache" });
  const emitir = (evento, dado) => aberto && res.write(`event: ${evento}\ndata: ${JSON.stringify(dado)}\n\n`);

  await espera(900);
  const nome = r.agente[1].replace(/^Agente (de )?/, "");
  for (const texto of [
    `${nome} assumiu`,
    `Consultando ${r.fontes.join(" e ")}`,
    "Escrevendo a resposta",
    "Conferindo os números",
  ]) {
    emitir("etapa", { texto, agente: r.agente[0], sessionId: sessao.id });
    await espera(1100);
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
    saldo: { tokens_plano: 1_840_000, tokens_comprado: 0, tokens_restantes: 1_840_000 },
  });
  res.end();
}

/** Atende o que é do chat; devolve `false` para o resto do mock seguir. */
export function atenderChat(req, res, url, cors) {
  if (url.pathname.endsWith("/functions/v1/ai-chat")) {
    void responder(req, res, cors);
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
