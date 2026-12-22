import { scrubTelemetry } from "@/lib/scrubTelemetry";
/**
 * Monitoring layer: Sentry com fallback no-op.
 *
 * Ativação:
 *   1. Definir VITE_SENTRY_DSN no .env (obrigatório para envio real)
 *   2. Opcional: VITE_SENTRY_ENV (default: import.meta.env.MODE)
 *   3. Opcional: VITE_SENTRY_TRACES_RATE (default: 0.1) — sample rate de transactions
 *      (legacy: VITE_SENTRY_TRACES_SAMPLE_RATE também aceito)
 *
 * Application Metrics (dashboard Explore > Metrics, ver ADR 0027): recordMetric()
 * usa a API nativa Sentry.metrics.{count,gauge,distribution} do SDK (>= 10.25.0).
 *
 * Carregamento (ADR 0070): o SDK vem por import dinâmico logo depois da primeira
 * pintura, fora do carregamento inicial. Até lá, chamadas e erros não tratados
 * esperam numa fila, na ordem em que chegaram; um erro antecipa o download.
 *
 * Sem DSN, roda em no-op (console em dev, silêncio em prod).
 */

import { env } from "./env";
import type { MonitoringSentry } from "./monitoringSentry";

type Extra = Record<string, unknown>;
/** Ajustes de agrupamento/severidade para um evento específico. */
export type CaptureOptions = {
  level?: "warning" | "error" | "fatal";
  /** Agrupa eventos parecidos num issue só (ex.: todo 403 da mesma rota). */
  fingerprint?: string[];
  tags?: Record<string, string>;
};
export type MetricTags = Record<string, string | number | boolean>;
export type MetricType = "count" | "gauge" | "distribution";

/** Sem e-mail nem nome de propósito: o Sentry identifica o usuário só pelo id. */
export interface MonitoringUser {
  id?: string;
  empresa_id?: string;
  role?: string;
}

export interface Monitoring {
  init(): void;
  /** Retorna o event id (Sentry) quando disponível, para exibir como código de referência. */
  captureException(error: unknown, extra?: Extra, opts?: CaptureOptions): string | undefined;
  captureMessage(message: string, level?: "info" | "warning" | "error", extra?: Extra): void;
  setUser(user: MonitoringUser | null): void;
  addBreadcrumb(message: string, data?: Extra): void;
  /**
   * Envia um bug report pro Sentry (User Feedback), sem abrir UI própria do SDK.
   * Best-effort: devolve o event id, ou undefined se o Sentry falhar ou demorar.
   */
  submitBugFeedback(message: string, opts?: { email?: string; name?: string }): Promise<string | undefined>;
  /** Métrica de aplicação (dashboard Explore > Metrics). Ver ADR 0027. */
  recordMetric(name: string, value: number, opts?: { type?: MetricType; unit?: string; tags?: MetricTags }): void;
}

const DEV = import.meta.env.DEV;
const DSN = env.VITE_SENTRY_DSN;

const SENSITIVE_KEYS =
  /password|senha|token|api_key|secret|authorization|cookie|cpf|cnpj|rg|pix|conta_bancaria|agencia|salario/i;

export const scrub = (value: unknown) => scrubTelemetry(value, SENSITIVE_KEYS);

const noopMonitoring: Monitoring = {
  init() {
    if (DEV) console.info("[monitoring] no-op mode (no VITE_SENTRY_DSN)");
  },
  captureException(error, extra, opts) {
    if (DEV) console.error("[monitoring] exception", error, scrub(extra), opts);
    return undefined;
  },
  captureMessage(message, level = "info", extra) {
    if (DEV) console[level === "error" ? "error" : "log"]("[monitoring]", message, scrub(extra));
  },
  setUser() {},
  addBreadcrumb(message, data) {
    if (DEV) console.debug("[monitoring] breadcrumb", message, scrub(data));
  },
  async submitBugFeedback(message) {
    if (DEV) console.info("[monitoring] bug feedback (no-op)", message);
    return undefined;
  },
  recordMetric(name, value, opts) {
    if (DEV) console.debug("[monitoring] metric", name, value, opts);
  },
};

const LIMITE_DA_FILA = 100;
const TENTATIVAS = 3;
const ESPERA_ENTRE_TENTATIVAS_MS = 10_000;

let sdk: MonitoringSentry | undefined;
let carregando: Promise<void> | undefined;
let tentativas = 0;
const fila: ((m: MonitoringSentry) => void)[] = [];

/** Usado pelo staleChunkReload: falha ao baixar o SDK não é motivo para recarregar a página. */
export const monitoramentoCarregando = () => carregando !== undefined;

function comSdk(acao: (m: MonitoringSentry) => void): void {
  if (sdk) acao(sdk);
  // Fila cheia descarta o que chega: os primeiros erros são os que explicam os demais.
  else if (fila.length < LIMITE_DA_FILA) fila.push(acao);
}

function carregar(): Promise<void> {
  carregando ??= import("./monitoringSentry")
    .then(({ sentryMonitoring }) => {
      pararDeEscutar();
      sentryMonitoring.init();
      sdk = sentryMonitoring;
      for (const acao of fila.splice(0)) acao(sentryMonitoring);
    })
    .catch(() => {
      // Rede caiu: a fila fica, e o app segue sem monitoramento até a próxima tentativa.
      if (sdk || ++tentativas >= TENTATIVAS) return;
      setTimeout(() => void carregar(), ESPERA_ENTRE_TENTATIVAS_MS);
    })
    .finally(() => {
      carregando = undefined;
    });
  return carregando;
}

function guardarErro(error: unknown, mecanismo: string): void {
  comSdk((m) => m.captureException(error, undefined, undefined, { mecanismo }));
  if (!sdk) void carregar();
}
const aoErro = (e: ErrorEvent) => guardarErro(e.error ?? e.message, "auto.browser.global_handlers.onerror");
const aoRejeitar = (e: PromiseRejectionEvent) =>
  guardarErro(e.reason, "auto.browser.global_handlers.onunhandledrejection");

/** O SDK instala os próprios ouvintes no init: os nossos saem para o erro não ir em dobro. */
function pararDeEscutar(): void {
  window.removeEventListener("error", aoErro);
  window.removeEventListener("unhandledrejection", aoRejeitar);
}

/** Formato do Sentry: 32 dígitos hexadecimais. Sem randomUUID, que falta no Safari antigo. */
const novoEventId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

const filaMonitoring: Monitoring = {
  init() {
    // Mesmo limite que o SDK usa: sem ele, o erro do boot chega com a pilha cortada em 10.
    Error.stackTraceLimit = 50;
    window.addEventListener("error", aoErro);
    window.addEventListener("unhandledrejection", aoRejeitar);
    const agendar = () =>
      window.requestIdleCallback
        ? window.requestIdleCallback(() => void carregar(), { timeout: 2000 })
        : setTimeout(() => void carregar(), 200);
    // Um quadro depois do próximo desenho: a tela primeiro, o SDK em seguida.
    requestAnimationFrame(() => setTimeout(agendar, 0));
  },
  captureException(error, extra, opts) {
    if (sdk) return sdk.captureException(error, extra, opts);
    // O código sai na hora (a tela de erro mostra) e o evento usa o mesmo.
    const eventId = novoEventId();
    comSdk((m) => m.captureException(error, extra, opts, { eventId }));
    void carregar();
    return eventId;
  },
  captureMessage(message, level, extra) {
    comSdk((m) => m.captureMessage(message, level, extra));
  },
  setUser(user) {
    comSdk((m) => m.setUser(user));
  },
  addBreadcrumb(message, data) {
    const quando = Date.now() / 1000;
    comSdk((m) => m.addBreadcrumb(message, data, quando));
  },
  async submitBugFeedback(message, opts) {
    // O relato já vai pro banco (SPEC 112): SDK que não chega em 3 s não segura o envio.
    if (!sdk) await Promise.race([carregar(), new Promise((resolve) => setTimeout(resolve, 3000))]);
    return sdk?.submitBugFeedback(message, opts);
  },
  recordMetric(name, value, opts) {
    comSdk((m) => m.recordMetric(name, value, opts));
  },
};

export const monitoring: Monitoring = DSN ? filaMonitoring : noopMonitoring;

export function initMonitoring() {
  monitoring.init();
}

/**
 * Reporta falha de `functions.invoke`/`fetch`/`.rpc` pro Sentry antes do catch
 * virar mensagem de UX. Sem isso, erro de rede/CORS/timeout nessas chamadas
 * nunca aparece no Sentry: o client engole a exceção pra mostrar um toast.
 */
export function reportInvokeError(error: unknown, fn: string, extra?: Extra): string | undefined {
  // FunctionsHttpError do supabase-js carrega o Response da function em `context`.
  const status = (error as { context?: { status?: number } })?.context?.status;
  if (status === 429) {
    monitoring.recordMetric("ai.rate_limited", 1, { tags: { fn } });
  }
  return monitoring.captureException(error, { fn, ...extra });
}
