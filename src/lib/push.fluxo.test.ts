import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ deletes: [] as unknown[][] }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      delete: () => ({
        eq: (col: string, val: string) => {
          h.deletes.push([col, val]);
          return Promise.resolve({ error: null });
        },
      }),
    }),
  },
}));

import {
  desligarPushAoSair,
  inscricaoAtual,
  inscrever,
  PermissaoNegadaError,
  permissaoAtual,
  chavePublicaVapid,
} from "./push";

const UA_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

function navegador({ permissao = "default", pedido = "granted", sub = null as unknown }) {
  const subscribe = vi.fn().mockResolvedValue({
    toJSON: () => ({ endpoint: "https://fcm/novo", keys: { p256dh: "k", auth: "a" } }),
  });
  const pushManager = { getSubscription: vi.fn().mockResolvedValue(sub), subscribe };
  const reg = { pushManager };
  const register = vi.fn().mockResolvedValue(reg);
  const getRegistration = vi.fn().mockResolvedValue(reg);
  Object.defineProperty(navigator, "userAgent", { value: UA_MAC, configurable: true });
  Object.defineProperty(navigator, "maxTouchPoints", { value: 0, configurable: true });
  Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
  Object.defineProperty(navigator, "serviceWorker", {
    value: { register, getRegistration, ready: Promise.resolve(reg) },
    configurable: true,
  });
  Object.defineProperty(window, "PushManager", { value: function PushManager() {}, configurable: true });
  Object.defineProperty(window, "Notification", {
    value: { permission: permissao, requestPermission: vi.fn().mockResolvedValue(pedido) },
    configurable: true,
  });
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
  return { subscribe, register, getRegistration, pushManager };
}

beforeEach(() => {
  h.deletes.length = 0;
  vi.stubEnv("VITE_VAPID_PUBLIC_KEY", "BAEC");
});
afterEach(() => {
  vi.unstubAllEnvs();
  delete (window as unknown as Record<string, unknown>).PushManager;
  delete (window as unknown as Record<string, unknown>).Notification;
  delete (navigator as unknown as Record<string, unknown>).serviceWorker;
});

describe("inscrever", () => {
  it("pede a permissão e inscreve com a chave pública", async () => {
    const nav = navegador({});
    await expect(inscrever()).resolves.toEqual({ endpoint: "https://fcm/novo", p256dh: "k", auth: "a" });
    expect(nav.subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
  });

  it("reaproveita a inscrição que o navegador já tem", async () => {
    const existente = { toJSON: () => ({ endpoint: "https://fcm/velho", keys: { p256dh: "k", auth: "a" } }) };
    const nav = navegador({ sub: existente });
    await expect(inscrever()).resolves.toMatchObject({ endpoint: "https://fcm/velho" });
    expect(nav.subscribe).not.toHaveBeenCalled();
  });

  it("registra o service worker quando o app ainda não registrou (dev)", async () => {
    const nav = navegador({});
    nav.getRegistration.mockResolvedValueOnce(undefined);
    await inscrever();
    expect(nav.register).toHaveBeenCalledWith("/sw.js");
  });

  it("permissão negada vira PermissaoNegadaError", async () => {
    navegador({ pedido: "denied" });
    await expect(inscrever()).rejects.toBeInstanceOf(PermissaoNegadaError);
  });
});

describe("estado do navegador", () => {
  it("lê a permissão e a inscrição atual", async () => {
    navegador({ permissao: "granted", sub: { endpoint: "https://fcm/x" } });
    expect(permissaoAtual()).toBe("granted");
    await expect(inscricaoAtual()).resolves.toEqual({ endpoint: "https://fcm/x" });
  });

  it("sem a API, permissão conta como negada e não há inscrição", async () => {
    expect(permissaoAtual()).toBe("denied");
    await expect(inscricaoAtual()).resolves.toBeNull();
  });

  it("chave pública vem do build", () => {
    expect(chavePublicaVapid()).toBe("BAEC");
  });
});

describe("desligarPushAoSair", () => {
  it("apaga o aparelho deste navegador e cancela a inscrição", async () => {
    const unsubscribe = vi.fn().mockResolvedValue(true);
    navegador({ sub: { endpoint: "https://fcm/x", unsubscribe } });
    await desligarPushAoSair();
    expect(h.deletes).toEqual([["endpoint", "https://fcm/x"]]);
    expect(unsubscribe).toHaveBeenCalled();
  });

  it("serviço de push travado: o logout segue depois de 1,5 s", async () => {
    vi.useFakeTimers();
    const nav = navegador({});
    nav.getRegistration.mockReturnValue(new Promise(() => {}));
    const fim = desligarPushAoSair();
    await vi.advanceTimersByTimeAsync(1500);
    await expect(fim).resolves.toBeUndefined();
    vi.useRealTimers();
  });

  it("falha ao cancelar não derruba o logout", async () => {
    navegador({ sub: { endpoint: "https://fcm/x", unsubscribe: vi.fn().mockRejectedValue(new Error("x")) } });
    await expect(desligarPushAoSair()).resolves.toBeUndefined();
  });

  it("sem inscrição, não faz nada", async () => {
    navegador({});
    await desligarPushAoSair();
    expect(h.deletes).toEqual([]);
  });
});
