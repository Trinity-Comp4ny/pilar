import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn() } }));

import { dadosDaInscricao, rotuloAparelho, suportePush } from "./push";

const UA = {
  macChrome:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  macSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  iphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  android:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
  windowsEdge:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0",
  firefoxLinux: "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
};

describe("rotuloAparelho", () => {
  it("nomeia navegador e sistema para a pessoa reconhecer o aparelho", () => {
    expect(rotuloAparelho(UA.macChrome)).toBe("Chrome no Mac");
    expect(rotuloAparelho(UA.macSafari)).toBe("Safari no Mac");
    expect(rotuloAparelho(UA.iphone)).toBe("Safari no iPhone");
    expect(rotuloAparelho(UA.android)).toBe("Chrome no Android");
    expect(rotuloAparelho(UA.windowsEdge)).toBe("Edge no Windows");
    expect(rotuloAparelho(UA.firefoxLinux)).toBe("Firefox no Linux");
  });

  it("iPad se apresenta como Mac; o toque denuncia", () => {
    expect(rotuloAparelho(UA.macSafari, 5)).toBe("Safari no iPad");
  });
});

describe("suportePush", () => {
  const original = { ua: navigator.userAgent };

  function ambiente({ ua, api = true, instalado = false }: { ua: string; api?: boolean; instalado?: boolean }) {
    Object.defineProperty(navigator, "userAgent", { value: ua, configurable: true });
    Object.defineProperty(navigator, "maxTouchPoints", { value: 0, configurable: true });
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    window.matchMedia = vi.fn().mockReturnValue({ matches: instalado }) as unknown as typeof window.matchMedia;
    if (api) {
      Object.defineProperty(navigator, "serviceWorker", { value: {}, configurable: true });
      Object.defineProperty(window, "PushManager", { value: function PushManager() {}, configurable: true });
      Object.defineProperty(window, "Notification", { value: { permission: "default" }, configurable: true });
    }
  }

  beforeEach(() => vi.stubEnv("VITE_VAPID_PUBLIC_KEY", "BPub"));
  afterEach(() => {
    vi.unstubAllEnvs();
    Object.defineProperty(navigator, "userAgent", { value: original.ua, configurable: true });
    delete (window as unknown as Record<string, unknown>).PushManager;
    delete (window as unknown as Record<string, unknown>).Notification;
    delete (navigator as unknown as Record<string, unknown>).serviceWorker;
  });

  it("Chrome no computador: suportado", () => {
    ambiente({ ua: UA.macChrome });
    expect(suportePush()).toBe("suportado");
  });

  it("iPhone no Safari: precisa adicionar à Tela de Início", () => {
    ambiente({ ua: UA.iphone, api: false });
    expect(suportePush()).toBe("precisa-instalar");
  });

  it("iPhone com o Pilar instalado: suportado", () => {
    ambiente({ ua: UA.iphone, instalado: true });
    expect(suportePush()).toBe("suportado");
  });

  it("navegador sem a API: não suportado", () => {
    ambiente({ ua: UA.firefoxLinux, api: false });
    expect(suportePush()).toBe("nao-suportado");
  });

  it("build sem chave VAPID: não configurado", () => {
    vi.stubEnv("VITE_VAPID_PUBLIC_KEY", "");
    ambiente({ ua: UA.macChrome });
    expect(suportePush()).toBe("nao-configurado");
  });
});

describe("dadosDaInscricao", () => {
  it("extrai endpoint e chaves da inscrição", () => {
    const sub = {
      toJSON: () => ({ endpoint: "https://fcm/x", keys: { p256dh: "k", auth: "a" } }),
    } as unknown as PushSubscription;
    expect(dadosDaInscricao(sub)).toEqual({ endpoint: "https://fcm/x", p256dh: "k", auth: "a" });
  });

  it("inscrição sem chave é erro", () => {
    const sub = { toJSON: () => ({ endpoint: "https://fcm/x", keys: {} }) } as unknown as PushSubscription;
    expect(() => dadosDaInscricao(sub)).toThrow("Inscrição de push sem chaves");
  });
});
