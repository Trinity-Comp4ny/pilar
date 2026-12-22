import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// O caminho entre o boot e a chegada do SDK (ADR 0070).
const sdk = vi.hoisted(() => ({
  falhar: 0,
  sentryMonitoring: {
    init: vi.fn(),
    captureException: vi.fn((_e: unknown, _x?: unknown, _o?: unknown, o?: { eventId?: string }) => o?.eventId ?? "sdk"),
    captureMessage: vi.fn(),
    setUser: vi.fn(),
    addBreadcrumb: vi.fn(),
    submitBugFeedback: vi.fn(async () => "fb-1"),
    recordMetric: vi.fn(),
  },
}));
const m = sdk.sentryMonitoring;

vi.mock("./env", () => ({ env: { VITE_SENTRY_DSN: "https://key@sentry.test/1" } }));

async function novo() {
  vi.resetModules();
  vi.doMock("./monitoringSentry", () => {
    if (sdk.falhar > 0) {
      sdk.falhar--;
      throw new Error("rede");
    }
    return { sentryMonitoring: m };
  });
  return import("./monitoring");
}

function rejeitarSemCatch(reason: unknown) {
  window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason }));
}

beforeEach(() => {
  vi.clearAllMocks();
  sdk.falhar = 0;
});

afterEach(() => {
  vi.useRealTimers();
});

describe("monitoring antes de o SDK chegar", () => {
  it("carrega sozinho depois da pintura, uma vez só", async () => {
    const { initMonitoring, monitoring } = await novo();
    initMonitoring();
    expect(m.init).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(m.init).toHaveBeenCalledTimes(1));
    expect(monitoring.captureException(new Error("depois"))).toBe("sdk");
    expect(m.init).toHaveBeenCalledTimes(1);
  });

  it("entrega o que esperava, na ordem, depois do init", async () => {
    const { monitoring } = await novo();
    monitoring.setUser({ id: "u1" });
    monitoring.addBreadcrumb("clicou", { a: 1 });
    monitoring.captureMessage("aviso", "warning");
    monitoring.recordMetric("n", 2);
    expect(m.setUser).not.toHaveBeenCalled();

    monitoring.captureException(new Error("x"));
    await vi.waitFor(() => expect(m.captureException).toHaveBeenCalled());
    const ordem = [m.init, m.setUser, m.addBreadcrumb, m.captureMessage, m.recordMetric, m.captureException].map(
      (f) => f.mock.invocationCallOrder[0]
    );
    expect(ordem).toEqual([...ordem].sort((a, b) => a - b));
    expect(m.addBreadcrumb).toHaveBeenCalledWith("clicou", { a: 1 }, expect.any(Number));
  });

  it("devolve na hora o código com que o evento vai sair", async () => {
    const { monitoring } = await novo();
    const erro = new Error("tela quebrou");
    const id = monitoring.captureException(erro, { a: 1 }, { level: "fatal" });
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    await vi.waitFor(() =>
      expect(m.captureException).toHaveBeenCalledWith(erro, { a: 1 }, { level: "fatal" }, { eventId: id })
    );
  });

  it("guarda erro não tratado e para de escutar quando o SDK assume", async () => {
    const { initMonitoring } = await novo();
    initMonitoring();
    const erro = new Error("solto");
    // O jsdom do Vitest reprova erro global que ninguém escuta, e o nosso ouvinte sai no meio.
    const escuta = vi.fn();
    window.addEventListener("error", escuta);
    window.dispatchEvent(new ErrorEvent("error", { error: erro }));
    rejeitarSemCatch("motivo");
    await vi.waitFor(() => expect(m.captureException).toHaveBeenCalledTimes(2));
    expect(m.captureException.mock.calls.map((c) => [c[0], c[3]])).toEqual([
      [erro, { mecanismo: "auto.browser.global_handlers.onerror" }],
      ["motivo", { mecanismo: "auto.browser.global_handlers.onunhandledrejection" }],
    ]);
    window.dispatchEvent(new ErrorEvent("error", { error: erro }));
    rejeitarSemCatch("de novo");
    window.removeEventListener("error", escuta);
    expect(m.captureException).toHaveBeenCalledTimes(2);
  });

  it("sem rede, guarda a fila e tenta de novo", async () => {
    vi.useFakeTimers();
    sdk.falhar = 1;
    const { monitoring, monitoramentoCarregando } = await novo();
    monitoring.captureException(new Error("offline"));
    expect(monitoramentoCarregando()).toBe(true);
    await vi.waitFor(() => expect(monitoramentoCarregando()).toBe(false));
    expect(m.captureException).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(10_000);
    await vi.waitFor(() => expect(m.captureException).toHaveBeenCalledTimes(1));
  });

  it("relato de bug espera o SDK", async () => {
    const { monitoring } = await novo();
    await expect(monitoring.submitBugFeedback("bug", { name: "Ana" })).resolves.toBe("fb-1");
    expect(m.submitBugFeedback).toHaveBeenCalledWith("bug", { name: "Ana" });
  });

  it("reportInvokeError conta 429 como métrica de rate limit", async () => {
    const { reportInvokeError } = await novo();
    reportInvokeError({ context: { status: 429 } }, "ai-chat", { extra: 1 });
    reportInvokeError(new Error("rede"), "x");
    await vi.waitFor(() => expect(m.captureException).toHaveBeenCalledTimes(2));
    expect(m.recordMetric).toHaveBeenCalledTimes(1);
    expect(m.recordMetric).toHaveBeenCalledWith("ai.rate_limited", 1, { tags: { fn: "ai-chat" } });
    expect(m.captureException.mock.calls[0][1]).toEqual({ fn: "ai-chat", extra: 1 });
  });
});
