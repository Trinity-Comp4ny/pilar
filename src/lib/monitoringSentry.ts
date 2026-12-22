/**
 * Implementação do monitoramento sobre o SDK do Sentry (~53 kB gzip).
 *
 * Só `monitoring.ts` importa este arquivo, e por `import()`: importar daqui de forma
 * estática devolve o SDK ao carregamento inicial (ADR 0070).
 */
import * as Sentry from "@sentry/react";
import { origemAtual } from "./origem";
import { scrubString } from "./scrubTelemetry";
import { env, sentryTracesSampleRate } from "./env";
import { appEnvironmentFromHost } from "./marketingSite";
import { scrub, type CaptureOptions, type MetricTags, type Monitoring } from "./monitoring";

/** De onde veio um erro guardado antes de o SDK chegar. */
export interface OrigemDoErro {
  /** Código já mostrado para a pessoa; o evento sai com o mesmo. */
  eventId?: string;
  /** Preenchido quando ninguém tratou o erro (window.onerror, promise sem catch). */
  mecanismo?: string;
}

export interface MonitoringSentry extends Monitoring {
  captureException(
    error: unknown,
    extra?: Record<string, unknown>,
    opts?: CaptureOptions,
    origem?: OrigemDoErro
  ): string | undefined;
  addBreadcrumb(message: string, data?: Record<string, unknown>, timestamp?: number): void;
}

// O host manda quando é um dos dois domínios conhecidos: a separação só por
// build (__SENTRY_ENVIRONMENT__ via VERCEL_ENV, ADR 0036) deixou sessão de
// staging.app.pilarsoft.com.br chegar como "production" e sujar a triagem.
// Fora deles (preview, localhost) vale VITE_SENTRY_ENV como override explícito
// e depois o valor do build.
const ENV = appEnvironmentFromHost() ?? env.VITE_SENTRY_ENV ?? __SENTRY_ENVIRONMENT__;
// Já validado como número em 0..1 por env.ts, que também resolve o nome legado
// VITE_SENTRY_TRACES_RATE. Antes, `Number(undefined ?? ...)` podia render NaN e uma
// var declarada vazia virava 0 sem ninguém notar.
const TRACES_RATE = sentryTracesSampleRate;

// Rotas públicas / pouco interessantes — drop transactions para economizar quota.
const IGNORED_TX_ROUTES = [/^\/privacidade/, /^\/cliente\/login/, /^\/login/, /^\/forgot-password/, /^\/status/];

/**
 * Replay de sessão com erro: a tela vai sem o conteúdo. Texto, campos e mídia
 * mascarados (padrão do SDK), então o replay mostra layout, cliques e navegação, mas
 * não nome de cliente, valor, salário ou documento. É o que o registro de tratamento
 * declara para o Sentry (docs/ROPA.md, item 14).
 */
export const OPCOES_REPLAY = { maskAllText: true, maskAllInputs: true, blockAllMedia: true } as const;

export const sentryMonitoring: MonitoringSentry = {
  init() {
    Sentry.init({
      dsn: env.VITE_SENTRY_DSN,
      environment: ENV,
      release: __SENTRY_RELEASE__,
      tracesSampleRate: TRACES_RATE,
      // Relativa às transactions JÁ amostradas, não ao total: repetir TRACES_RATE aqui
      // perfilava 10% de 10% (1% das navegações) e a aba Profiles ficava vazia. 1.0 =
      // toda transaction amostrada leva profile; o custo continua controlado por
      // TRACES_RATE. Só Chromium perfila, e só com o header Document-Policy: js-profiling
      // no HTML (vercel.json).
      profilesSampleRate: 1.0,
      replaysSessionSampleRate: 0,
      replaysOnErrorSampleRate: 1.0,
      sendDefaultPii: false,
      // Replay entra depois, pela CDN (abaixo): no bundle ele pesava ~260 KB de fonte
      // na entrada de toda página, para gravar só sessões com erro.
      integrations: [Sentry.browserTracingIntegration()],
      beforeSendTransaction(event) {
        event.tags = { ...event.tags, origin: origemAtual() };
        const txName = event.transaction ?? "";
        if (IGNORED_TX_ROUTES.some((re) => re.test(txName))) return null;
        if (event.transaction) event.transaction = scrubString(event.transaction);
        if (event.request?.url) event.request.url = scrubString(event.request.url);
        return event;
      },
      beforeSend(event) {
        event.tags = { ...event.tags, origin: origemAtual() };
        if (event.request?.url) event.request.url = scrubString(event.request.url);
        if (event.request?.data) {
          event.request.data = scrub(event.request.data);
        }
        if (event.extra) {
          event.extra = scrub(event.extra) as Record<string, unknown>;
        }
        if (event.contexts?.state) {
          event.contexts.state = scrub(event.contexts.state) as typeof event.contexts.state;
        }
        return event;
      },
    });
    // Profiling via CDN da própria Sentry (script já liberado no CSP, vercel.json),
    // fora do bundle de entrada: adicionar direto em `integrations` acima estourava
    // o orçamento de bundle (ver scripts/check-bundle-size.mjs) por ~4kB pra todo
    // usuário, mesmo quem nunca cai na amostra de profilesSampleRate. Falha de rede
    // aqui é não-fatal: resto do Sentry (erro, tracing, replay) já está ativo.
    Sentry.lazyLoadIntegration("browserProfilingIntegration")
      .then((integrationFn) => Sentry.addIntegration(integrationFn()))
      .catch(() => undefined);
    // Replay de sessão com erro (replaysOnErrorSampleRate acima), também pela CDN. Os
    // primeiros instantes antes do script chegar não entram na gravação; o erro em si e
    // o tracing já estão ativos desde o init.
    Sentry.lazyLoadIntegration("replayIntegration")
      .then((integrationFn) => Sentry.addIntegration(integrationFn(OPCOES_REPLAY)))
      .catch(() => undefined);
    // beforeSend só roda pra eventos de erro: sendFeedback() emite um evento
    // tipo "feedback" à parte, que precisa do próprio scrub aqui.
    Sentry.getClient()?.on("beforeSendFeedback", (feedback) => {
      const ctx = feedback.contexts?.feedback;
      if (!ctx) return;
      ctx.message = scrubString(ctx.message);
      if (ctx.name) ctx.name = scrubString(ctx.name);
    });
  },
  captureException(error, extra, opts = {}, origem = {}) {
    return Sentry.captureException(error, {
      event_id: origem.eventId,
      mechanism: origem.mecanismo ? { handled: false, type: origem.mecanismo } : undefined,
      captureContext: {
        extra: scrub(extra) as Record<string, unknown>,
        ...(opts.level && { level: opts.level }),
        ...(opts.fingerprint && { fingerprint: opts.fingerprint }),
        ...(opts.tags && { tags: opts.tags }),
      },
    });
  },
  captureMessage(message, level = "info", extra) {
    Sentry.captureMessage(message, { level, extra: scrub(extra) as Record<string, unknown> });
  },
  setUser(user) {
    if (!user) {
      Sentry.setUser(null);
      return;
    }
    Sentry.setUser({ id: user.id });
    if (user.empresa_id) Sentry.setTag("empresa_id", user.empresa_id);
    if (user.role) Sentry.setTag("role", user.role);
  },
  addBreadcrumb(message, data, timestamp) {
    Sentry.addBreadcrumb({
      message,
      data: scrub(data) as Record<string, unknown>,
      level: "info",
      ...(timestamp && { timestamp }),
    });
  },
  async submitBugFeedback(message, opts = {}) {
    // O relato já vai pro banco (SPEC 112): adblock ou rede lenta no Sentry não
    // pode segurar o envio, então corta em 3 s e segue sem o id.
    const timeout = new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 3000));
    const envio = Sentry.sendFeedback({ message, email: opts.email, name: opts.name }).catch(() => undefined);
    return Promise.race([envio, timeout]);
  },
  recordMetric(name, value, opts = {}) {
    const { type = "count", unit, tags } = opts;
    const options = {
      ...(unit && { unit }),
      ...(tags && { attributes: scrub(tags) as MetricTags }),
    };
    if (type === "gauge") Sentry.metrics.gauge(name, value, options);
    else if (type === "distribution") Sentry.metrics.distribution(name, value, options);
    else Sentry.metrics.count(name, value, options);
  },
};
