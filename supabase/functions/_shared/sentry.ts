/**
 * Sentry para Edge Functions — envia erros via HTTP envelope (sem SDK).
 *
 * Por que envelope direto: SDK Deno do Sentry traz dependências pesadas
 * (Node compat shims, integrations não usadas no edge runtime). Envelope
 * é uma única chamada fetch, zero deps, e é estável desde 2020.
 *
 * Ativação: setar `SENTRY_DSN` nos secrets do Supabase.
 *   supabase secrets set SENTRY_DSN=https://xxx@oyyy.ingest.sentry.io/zzz
 *
 * Performance Monitoring (transactions):
 *   - SENTRY_TRACES_RATE (default 0.1) — fração de invocações enviadas como transaction.
 *   - Cada transaction tem op="edge.function", name=fnName, duração medida via Date.now().
 *
 * AI Agent Monitoring (dashboard Insights > Agents):
 *   - recordGenAiSpan() registra spans `gen_ai.*` (convenção OTel Gen AI que o Sentry lê
 *     pra popular o dashboard de agentes: modelo, tokens, custo, execuções).
 *   - Cada invocação de withSentry abre um AsyncLocalStorage novo pra coletar os spans
 *     chamados durante aquele request (ex.: em ai-client.ts), sem precisar passar
 *     contexto manualmente pelos 14 handlers `ai-*`.
 *   - `gen_ai.input.messages`/`gen_ai.output.messages` (replay de conversa em
 *     Insights > Agents) só saem quando SENTRY_ENV é de dev (ADR 0053, revisa o 0027).
 *     Staging, produção, valor vazio ou digitado errado mandam só metadado: modelo,
 *     tokens, latência, empresa. Ver conteudoGenAiPorAmbiente().
 *   - `gen_ai.conversation.id` (setado pelo caller) agrupa spans da mesma conversa na
 *     tela Conversations. `setSentryUser()` identifica quem está por trás da conversa.
 *
 * Application Metrics (dashboard Explore > Metrics):
 *   - recordMetric() manda um envelope `trace_metric` (contador/gauge/distribuição,
 *     ver ADR 0027). Não é amostrado por SENTRY_TRACES_RATE: métrica agregada perde
 *     precisão se for sampleada como uma trace.
 *
 * Sem DSN: roda em no-op (apenas console).
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { fetchComTempo } from "./http.ts";

// `EdgeRuntime` só existe no runtime do Supabase (e no `supabase functions serve`
// local); em `deno check`/testes fora dele, cai no fallback (a promise ainda roda,
// só sem a garantia de sobreviver ao fim da resposta).
declare const EdgeRuntime: { waitUntil?: (promise: Promise<unknown>) => void } | undefined;

export function waitUntil(promise: Promise<unknown>): void {
  if (typeof EdgeRuntime !== "undefined" && typeof EdgeRuntime.waitUntil === "function") {
    EdgeRuntime.waitUntil(promise);
  }
}

const DSN = Deno.env.get("SENTRY_DSN") ?? "";
const ENVIRONMENT = Deno.env.get("SENTRY_ENV") ?? Deno.env.get("DENO_ENV") ?? "production";
const RELEASE = Deno.env.get("SENTRY_RELEASE") ?? undefined;
const TRACES_RATE = (() => {
  const raw = Number(Deno.env.get("SENTRY_TRACES_RATE") ?? "0.1");
  if (!Number.isFinite(raw) || raw < 0) return 0;
  if (raw > 1) return 1;
  return raw;
})();

interface ParsedDsn {
  host: string;
  projectId: string;
  publicKey: string;
  envelopeUrl: string;
}

function parseDsn(dsn: string): ParsedDsn | null {
  if (!dsn) return null;
  try {
    const u = new URL(dsn);
    const projectId = u.pathname.replace(/^\//, "");
    if (!u.username || !projectId) return null;
    return {
      host: u.host,
      projectId,
      publicKey: u.username,
      envelopeUrl: `${u.protocol}//${u.host}/api/${projectId}/envelope/`,
    };
  } catch {
    return null;
  }
}

const PARSED = parseDsn(DSN);

export interface SentryContext {
  fn?: string;
  user?: { id?: string; empresa_id?: string };
  tags?: Record<string, string>;
  fingerprint?: string[];
  extra?: Record<string, unknown>;
}

/** Span `gen_ai.*` (convenção OTel Gen AI). Ver recordGenAiSpan. */
export interface GenAiSpanInput {
  op: "gen_ai.chat" | "gen_ai.invoke_agent" | "gen_ai.execute_tool";
  name: string;
  // unknown (não só string|number|boolean) porque gen_ai.input.messages/output.messages
  // carregam array de {role, content}, não um valor primitivo.
  attributes: Record<string, unknown>;
  startMs: number;
  endMs: number;
  status?: "ok" | "error";
}

const genAiSpanStore = new AsyncLocalStorage<GenAiSpanInput[]>();

// Allowlist, não blocklist: qualquer ambiente fora daqui (inclusive "", "prod " ou
// "stagign") cai no lado seguro e não manda conteúdo de cliente pro Sentry (ADR 0053).
const AMBIENTES_COM_CONTEUDO_GEN_AI = new Set(["development", "dev", "local"]);
const ATRIBUTOS_DE_CONTEUDO_GEN_AI = ["gen_ai.input.messages", "gen_ai.output.messages"];

/** Tira prompt e resposta dos atributos do span fora de dev. Metadado passa sempre. */
export function conteudoGenAiPorAmbiente(
  attributes: Record<string, unknown>,
  environment: string
): Record<string, unknown> {
  if (AMBIENTES_COM_CONTEUDO_GEN_AI.has(environment)) return attributes;
  const out = { ...attributes };
  for (const key of ATRIBUTOS_DE_CONTEUDO_GEN_AI) delete out[key];
  return out;
}

/**
 * Registra um span gen_ai.* pra aparecer no dashboard Insights > Agents do Sentry.
 * Só tem efeito dentro do ciclo de vida de um handler envolvido por withSentry
 * (fora disso, getStore() é undefined e a chamada é um no-op silencioso).
 */
export function recordGenAiSpan(span: GenAiSpanInput): void {
  genAiSpanStore.getStore()?.push(span);
}

/** Só id e empresa: o Sentry não recebe contato da pessoa (docs/ROPA.md, item 14). */
export interface SentryUserInfo {
  id?: string;
  empresa_id?: string;
}

const sentryUserStore = new AsyncLocalStorage<{ value?: SentryUserInfo }>();

/** Trace da invocação atual: erro capturado dentro do handler cai no mesmo trace da transaction. */
interface TraceAtual {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  erroReportado?: boolean;
}

const traceStore = new AsyncLocalStorage<TraceAtual>();

/**
 * Lê o header `sentry-trace` (`<trace_id>-<span_id>[-<sampled>]`) que o SDK do browser
 * manda quando a URL está em tracePropagationTargets. Com ele, a transaction da edge
 * entra no trace do clique que a disparou (front → edge → modelo num trace só), em vez
 * de abrir um trace órfão.
 */
export function lerSentryTrace(
  header: string | null
): { traceId: string; parentSpanId: string; sampled?: boolean } | null {
  const m = /^([0-9a-f]{32})-([0-9a-f]{16})(?:-([01]))?$/i.exec(header?.trim() ?? "");
  if (!m) return null;
  return { traceId: m[1].toLowerCase(), parentSpanId: m[2].toLowerCase(), sampled: m[3] ? m[3] === "1" : undefined };
}

/**
 * Identifica o usuário/empresa da invocação atual, pra popular a coluna "User" do
 * dashboard Conversations (Insights > Agents) do Sentry (ver ADR 0027). Chamar dentro
 * de um handler envolvido por withSentry, assim que o usuário for resolvido (ex.: logo
 * após auth.getUser()). Sem efeito fora desse ciclo de vida (no-op silencioso).
 */
export function setSentryUser(user: SentryUserInfo): void {
  const box = sentryUserStore.getStore();
  if (box) box.value = user;
}

const SENSITIVE_KEYS = /password|senha|token|api_key|secret|authorization|cookie|cpf|cnpj/i;

// Padrões PII brasileiros: mascarados em valores string mesmo quando a key é benigna
// (relevante pro conteúdo livre de gen_ai.input.messages/output.messages). Espelha
// src/lib/monitoring.ts (runtime separado, Deno edge não importa código do Vite app).
const PII_PATTERNS: Array<{ re: RegExp; replace: string }> = [
  { re: /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, replace: "[CPF]" },
  { re: /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, replace: "[CNPJ]" },
  { re: /\b\d{5}-?\d{3}\b/g, replace: "[CEP]" },
  { re: /\b(?:\d[ -]?){13,16}\d\b/g, replace: "[CARD]" },
];

function scrubString(s: string): string {
  let out = s;
  for (const { re, replace } of PII_PATTERNS) {
    out = out.replace(re, replace);
  }
  return out;
}

/** Mascara chaves sensíveis e padrões de PII brasileiros em qualquer valor aninhado. */
export function scrub(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[max depth]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return scrubString(value);
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => scrub(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = SENSITIVE_KEYS.test(k) ? "***" : scrub(v, depth + 1);
  }
  return out;
}

function genEventId(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

function buildException(err: unknown) {
  if (err instanceof Error) {
    const frames = (err.stack ?? "")
      .split("\n")
      .slice(1)
      .map((line) => ({ filename: line.trim() }))
      .filter((f) => f.filename);
    return {
      values: [
        {
          type: err.name || "Error",
          value: String(err.message ?? ""),
          stacktrace: { frames: frames.reverse() },
        },
      ],
    };
  }
  return { values: [{ type: tipoDeNaoErro(err), value: mensagemDeNaoErro(err) }] };
}

// Erro do supabase-js/PostgREST chega como objeto simples ({ message, code, details }).
// String(obj) virava "[object Object]" e juntava falhas sem relação num issue só (PILAR-30).
function tipoDeNaoErro(err: unknown): string {
  const nome = (err as { name?: unknown } | null)?.name;
  return typeof nome === "string" && nome ? nome : "NonError";
}

function mensagemDeNaoErro(err: unknown): string {
  if (err === null || typeof err !== "object") return String(err);
  const { message, code } = err as { message?: unknown; code?: unknown };
  if (typeof message === "string" && message) return typeof code === "string" ? `${message} (${code})` : message;
  try {
    return JSON.stringify(scrub(err)).slice(0, 500);
  } catch {
    return String(err);
  }
}

export async function captureException(err: unknown, ctx: SentryContext = {}): Promise<void> {
  if (!PARSED) return;

  const eventId = genEventId();
  const timestamp = new Date().toISOString();
  const trace = traceStore.getStore();
  if (trace) trace.erroReportado = true;

  const event = {
    event_id: eventId,
    timestamp,
    platform: "javascript",
    level: "error",
    environment: ENVIRONMENT,
    release: RELEASE,
    server_name: ctx.fn,
    fingerprint: ctx.fingerprint,
    tags: { runtime: "deno-edge", ...(ctx.fn && { fn: ctx.fn }), ...(ctx.tags ?? {}) },
    user: ctx.user ? { id: ctx.user.id, segment: ctx.user.empresa_id } : undefined,
    extra: ctx.extra ? (scrub(ctx.extra) as Record<string, unknown>) : undefined,
    exception: buildException(err),
    ...(trace && { contexts: { trace: { trace_id: trace.traceId, span_id: trace.spanId } } }),
  };

  const envelopeHeader = JSON.stringify({
    event_id: eventId,
    sent_at: timestamp,
    dsn: DSN,
  });
  const itemHeader = JSON.stringify({ type: "event" });
  const body = `${envelopeHeader}\n${itemHeader}\n${JSON.stringify(event)}`;

  try {
    const res = await fetchComTempo(PARSED.envelopeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${PARSED.publicKey}, sentry_client=pilar-edge/1.0`,
      },
      body,
    });
    if (!res.ok) {
      console.warn(`[sentry] envelope rejected ${res.status}`);
    }
  } catch (e) {
    console.warn(`[sentry] failed to send: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/**
 * Envia uma transaction (Performance) como envelope Sentry.
 * Transaction = um span raiz com timing start/end.
 */
async function sendTransaction(params: {
  fnName: string;
  startMs: number;
  endMs: number;
  status: "ok" | "internal_error";
  httpStatus?: number;
  method?: string;
  url?: string;
  genAiSpans?: GenAiSpanInput[];
  user?: SentryUserInfo;
  trace: TraceAtual;
}): Promise<void> {
  if (!PARSED) return;

  const eventId = genEventId();
  const { traceId, spanId, parentSpanId } = params.trace;
  const sentAt = new Date().toISOString();
  const startTs = params.startMs / 1000;
  const endTs = params.endMs / 1000;

  const spans = (params.genAiSpans ?? []).map((s) => ({
    span_id: crypto.randomUUID().replace(/-/g, "").slice(0, 16),
    trace_id: traceId,
    parent_span_id: spanId,
    op: s.op,
    description: s.name,
    start_timestamp: s.startMs / 1000,
    timestamp: s.endMs / 1000,
    status: s.status ?? "ok",
    data: conteudoGenAiPorAmbiente(s.attributes, ENVIRONMENT),
  }));

  const event = {
    event_id: eventId,
    type: "transaction",
    transaction: params.fnName,
    platform: "javascript",
    environment: ENVIRONMENT,
    release: RELEASE,
    server_name: params.fnName,
    timestamp: endTs,
    start_timestamp: startTs,
    user: params.user ? { id: params.user.id, segment: params.user.empresa_id } : undefined,
    tags: {
      runtime: "deno-edge",
      fn: params.fnName,
      ...(params.method && { method: params.method }),
      ...(params.httpStatus && { http_status: String(params.httpStatus) }),
    },
    contexts: {
      trace: {
        trace_id: traceId,
        span_id: spanId,
        op: "edge.function",
        ...(parentSpanId && { parent_span_id: parentSpanId }),
        status: params.status,
        ...(params.url && { data: { "http.url": params.url } }),
      },
    },
    spans,
  };

  const envelopeHeader = JSON.stringify({ event_id: eventId, sent_at: sentAt, dsn: DSN });
  const itemHeader = JSON.stringify({ type: "transaction" });
  const body = `${envelopeHeader}\n${itemHeader}\n${JSON.stringify(event)}`;

  try {
    const res = await fetchComTempo(PARSED.envelopeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${PARSED.publicKey}, sentry_client=pilar-edge/1.0`,
      },
      body,
    });
    if (!res.ok) console.warn(`[sentry] tx envelope rejected ${res.status}`);
  } catch (e) {
    console.warn(`[sentry] tx failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/**
 * Envolve um handler de Edge Function. Captura exceções não tratadas em Sentry,
 * registra uma transaction (Performance) com sampling, e retorna 500 sem vazar
 * detalhes pro cliente.
 *
 * Uso:
 *   serve(withSentry("pilar-checkout-webhook", async (req) => { ... }))
 */
export function withSentry(
  fnName: string,
  handler: (req: Request) => Promise<Response>
): (req: Request) => Promise<Response> {
  return async (req: Request) => {
    // Amostragem de performance (custo): só uma fração das invocações vira transaction
    // "normal". Mas se a invocação gerou spans gen_ai.* (Insights > Agents), a transaction
    // sempre sai (genAiSpans.length > 0 abaixo), senão o dashboard de agentes perderia ~90%
    // das execuções por causa de uma amostragem que não tem relação com agent monitoring.
    // Se o browser mandou o trace, vale a decisão de amostragem dele: trace pela metade
    // (front sem a edge, ou o contrário) não serve pra investigar latência.
    const pai = lerSentryTrace(req.headers.get("sentry-trace"));
    const performanceSampled = PARSED ? (pai?.sampled ?? Math.random() < TRACES_RATE) : false;
    const trace: TraceAtual = {
      traceId: pai?.traceId ?? crypto.randomUUID().replace(/-/g, ""),
      spanId: crypto.randomUUID().replace(/-/g, "").slice(0, 16),
      ...(pai && { parentSpanId: pai.parentSpanId }),
    };
    const startMs = Date.now();
    let response: Response;
    let status: "ok" | "internal_error" = "ok";
    let httpStatus: number | undefined;
    const genAiSpans: GenAiSpanInput[] = [];
    const userBox: { value?: SentryUserInfo } = {};

    try {
      response = await traceStore.run(trace, () =>
        sentryUserStore.run(userBox, () => genAiSpanStore.run(genAiSpans, () => handler(req)))
      );
      httpStatus = response.status;
      if (response.status >= 500) {
        status = "internal_error";
        if (PARSED && !trace.erroReportado) {
          // Um 5xx tratado conta como erro mesmo quando o trace não foi amostrado.
          // O corpo pode conter dados de cliente, então só enviamos status e função.
          const task = traceStore.run(trace, () =>
            captureException(new Error(`${fnName} retornou HTTP ${httpStatus}`), {
              fn: fnName,
              tags: { method: req.method, http_status: String(httpStatus) },
              fingerprint: ["edge-http-5xx", fnName, String(httpStatus)],
              user: userBox.value,
            })
          ).catch(() => undefined);
          waitUntil(task);
        }
      }
    } catch (err) {
      status = "internal_error";
      await traceStore.run(trace, () =>
        captureException(err, {
          fn: fnName,
          tags: { method: req.method },
          extra: { url: req.url },
          user: userBox.value,
        })
      );
      response = new Response(JSON.stringify({ error: "Internal Server Error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
      httpStatus = 500;
    }

    if (performanceSampled || genAiSpans.length > 0) {
      // Fire-and-forget pra não atrasar a resposta, mas SEM waitUntil o isolate do
      // edge-runtime pode congelar assim que a Response é retornada, matando o fetch
      // do envelope no meio (transaction nunca chega no Sentry). EdgeRuntime.waitUntil
      // é o mecanismo do próprio runtime da Supabase (mesma ideia do ctx.waitUntil do
      // Cloudflare Workers) pra manter a promise viva depois da resposta.
      const task = sendTransaction({
        fnName,
        startMs,
        endMs: Date.now(),
        status,
        user: userBox.value,
        httpStatus,
        method: req.method,
        url: req.url,
        genAiSpans,
        trace,
      }).catch(() => undefined);
      waitUntil(task);
    }

    return response;
  };
}

/**
 * Check-in HTTP no Sentry Crons (Insights > Crons), lado Edge Function.
 *
 * Espelha public.sentry_cron_checkin() do lado SQL (ver
 * 20260897000000_sentry_cron_monitoring.sql — mesma DSN, mesmo formato de URL).
 * Existe uma versão em SQL e uma aqui porque nem todo cron roda como função
 * Postgres: os que disparam uma Edge Function via net.http_post (fire-and-forget)
 * não têm como confirmar sucesso no lado SQL, então o check-in tem que vir de
 * dentro da própria function, que sabe se realmente terminou.
 */
export async function cronCheckin(
  monitorSlug: string,
  status: "in_progress" | "ok" | "error",
  checkInId?: string
): Promise<string | undefined> {
  if (!PARSED) return checkInId;
  const id = checkInId ?? crypto.randomUUID();
  const url =
    `https://${PARSED.host}/api/${PARSED.projectId}/cron/${monitorSlug}/${PARSED.publicKey}/` +
    `?status=${status}&check_in_id=${id}&environment=${ENVIRONMENT}`;
  try {
    const res = await fetchComTempo(url, {}, 5_000);
    if (!res.ok) console.warn(`[sentry] cron check-in rejeitado ${res.status}`);
  } catch (e) {
    console.warn(`[sentry] cron check-in falhou: ${e instanceof Error ? e.message : String(e)}`);
  }
  return id;
}

/**
 * Envolve o handler de um cron disparado por net.http_post e faz UM check-in no
 * Sentry Crons ao fim de cada execução: `ok` em resposta 2xx/3xx, `error` em
 * resposta 4xx/5xx ou exceção. Execução que nem termina (timeout, crash do
 * isolate) não faz check-in, e o Sentry acusa `missed` pelo agendamento.
 *
 * Existe porque o padrão manual (in_progress/ok/error espalhados no corpo, como no
 * guardiao-margem-cron) ficou só numa função: trial-expiry-cron passou semanas sem
 * enviar aviso nenhum e ninguém soube. Resposta 401/403/405 não faz check-in: é
 * chamada sem o segredo do cron (scanner, curl manual), não uma execução do job.
 */
export function withCronMonitor(
  monitorSlug: string,
  handler: (req: Request) => Promise<Response>
): (req: Request) => Promise<Response> {
  return async (req: Request) => {
    let res: Response;
    try {
      res = await handler(req);
    } catch (err) {
      await cronCheckin(monitorSlug, "error");
      throw err;
    }
    if (![401, 403, 405].includes(res.status)) {
      await cronCheckin(monitorSlug, res.status < 400 ? "ok" : "error");
    }
    return res;
  };
}

/**
 * `withSentry` + `withCronMonitor` numa chamada só, para cron disparado por
 * net.http_post. O slug do monitor é o nome do job no pg_cron.
 *
 * Uso:
 *   serve(withSentryCron("trial-expiry-cron", "trial-expiry-daily", async (req) => { ... }))
 */
export function withSentryCron(
  fnName: string,
  monitorSlug: string,
  handler: (req: Request) => Promise<Response>
): (req: Request) => Promise<Response> {
  return withSentry(fnName, withCronMonitor(monitorSlug, handler));
}

export type MetricType = "counter" | "gauge" | "distribution";

/**
 * Registra uma métrica de aplicação (dashboard Explore > Metrics) via envelope
 * `trace_metric`. Fire-and-forget (waitUntil), nunca atrasa nem quebra o handler.
 *
 * Sem trace/span pai: cada chamada gera um trace_id próprio (SDKs do Sentry aceitam
 * misturar métricas de traces diferentes no mesmo envelope), o que é suficiente pra
 * agregação numérica, não precisamos correlacionar com a transaction da request.
 */
export function recordMetric(
  name: string,
  value: number,
  opts: { type?: MetricType; unit?: string; tags?: Record<string, string | number | boolean> } = {}
): void {
  if (!PARSED) return;

  const attributes: Record<string, { value: string | number | boolean; type: string }> | undefined = opts.tags
    ? Object.fromEntries(
        Object.entries(scrub(opts.tags) as Record<string, string | number | boolean>).map(([k, v]) => [
          k,
          {
            value: v,
            type: typeof v === "boolean" ? "boolean" : typeof v === "number" ? "double" : "string",
          },
        ])
      )
    : undefined;

  const item = {
    timestamp: Date.now() / 1000,
    trace_id: crypto.randomUUID().replace(/-/g, ""),
    name,
    type: opts.type ?? "counter",
    value,
    ...(opts.unit && { unit: opts.unit }),
    ...(attributes && { attributes }),
  };

  const eventId = genEventId();
  const envelopeHeader = JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString(), dsn: DSN });
  const itemHeader = JSON.stringify({
    type: "trace_metric",
    item_count: 1,
    content_type: "application/vnd.sentry.items.trace-metric+json",
  });
  const body = `${envelopeHeader}\n${itemHeader}\n${JSON.stringify({ items: [item] })}`;

  const task = fetchComTempo(PARSED.envelopeUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-sentry-envelope",
      "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${PARSED.publicKey}, sentry_client=pilar-edge/1.0`,
    },
    body,
  })
    .then((res) => {
      if (!res.ok) console.warn(`[sentry] metric envelope rejected ${res.status}`);
    })
    .catch((e) => {
      console.warn(`[sentry] metric failed to send: ${e instanceof Error ? e.message : String(e)}`);
    });
  waitUntil(task);
}
