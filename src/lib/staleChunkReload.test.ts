import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initStaleChunkReload, isStaleChunkError, tentarReloadPorChunkVelho } from "./staleChunkReload";

const monitoramento = vi.hoisted(() => ({ carregando: false }));
vi.mock("./monitoring", () => ({ monitoramentoCarregando: () => monitoramento.carregando }));

/**
 * As mensagens abaixo são as REAIS que o Sentry registrou neste projeto, não
 * invenções. Se alguém apertar a regex e uma delas voltar a ser tratada como erro
 * de aplicação, o usuário passa a ver tela de erro depois de deploy outra vez.
 */
describe("isStaleChunkError: assinaturas vistas em produção", () => {
  it("PILAR-D: React.lazy recebeu módulo sem default (fallback de SPA)", () => {
    expect(isStaleChunkError(new TypeError("Cannot read properties of undefined (reading 'default')"))).toBe(true);
  });

  it("PILAR-6: importing a module script failed", () => {
    expect(isStaleChunkError(new TypeError("Importing a module script failed."))).toBe(true);
  });

  it("PILAR-5: variante do Safari, avaliando .default", () => {
    expect(isStaleChunkError(new TypeError("undefined is not an object (evaluating 't.SettingsDialog.default')"))).toBe(
      true
    );
  });

  it("PILAR-4: failed to fetch dynamically imported module", () => {
    expect(
      isStaleChunkError(
        new TypeError(
          "Failed to fetch dynamically imported module: https://app.pilarsoft.com.br/assets/SettingsDialog-CtdKNYD6.js"
        )
      )
    ).toBe(true);
  });

  it("host devolveu HTML no lugar do js", () => {
    expect(
      isStaleChunkError(
        new TypeError(
          "Failed to load module script: Expected a JavaScript module script but the server responded with a MIME type of 'text/html'. Strict MIME type checking is enforced for module scripts per HTML spec."
        )
      )
    ).toBe(true);
  });
});

describe("isStaleChunkError: Safari", () => {
  it("PILAR-37: 'text/html' is not a valid JavaScript MIME type", () => {
    expect(isStaleChunkError(new TypeError("'text/html' is not a valid JavaScript MIME type."))).toBe(true);
  });
});

describe("tentarReloadPorChunkVelho: guarda anti-loop por janela", () => {
  const reload = vi.fn();

  beforeEach(() => {
    sessionStorage.clear();
    reload.mockClear();
    vi.stubGlobal("location", { ...window.location, reload });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("recarrega na primeira vez", () => {
    expect(tentarReloadPorChunkVelho(1_000_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("não recarrega de novo logo em seguida (reload não resolveu)", () => {
    tentarReloadPorChunkVelho(1_000_000);
    expect(tentarReloadPorChunkVelho(1_010_000)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("PILAR-2Q: outro deploy horas depois na mesma aba recarrega outra vez", () => {
    tentarReloadPorChunkVelho(1_000_000);
    expect(tentarReloadPorChunkVelho(1_000_000 + 3 * 60 * 60 * 1000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
});

describe("isStaleChunkError: não confunde erro de verdade", () => {
  it("erro de RLS não vira reload", () => {
    expect(isStaleChunkError(new Error('new row violates row-level security policy for table "clientes"'))).toBe(false);
  });

  it("undefined em outra propriedade não vira reload", () => {
    expect(isStaleChunkError(new TypeError("Cannot read properties of undefined (reading 'nome')"))).toBe(false);
  });

  it("erro sem mensagem não vira reload", () => {
    expect(isStaleChunkError(null)).toBe(false);
    expect(isStaleChunkError(undefined)).toBe(false);
    expect(isStaleChunkError({})).toBe(false);
  });
});

describe("initStaleChunkReload: SDK de monitoramento que não baixou", () => {
  const reload = vi.fn();
  const falhar = (mensagem: string) => {
    sessionStorage.clear();
    reload.mockClear();
    window.dispatchEvent(Object.assign(new Event("vite:preloadError"), { payload: new Error(mensagem) }));
    return reload.mock.calls.length;
  };

  it("não recarrega a página, mas continua recarregando por tela velha", () => {
    vi.stubGlobal("location", { ...window.location, reload });
    initStaleChunkReload();
    monitoramento.carregando = true;
    expect(falhar("Failed to fetch dynamically imported module: https://x/assets/monitoringSentry-a1.js")).toBe(0);
    expect(falhar("Importing a module script failed.")).toBe(0);
    expect(falhar("Failed to fetch dynamically imported module: https://x/assets/Obras-a1.js")).toBe(1);
    monitoramento.carregando = false;
    expect(falhar("Importing a module script failed.")).toBe(1);
    vi.unstubAllGlobals();
  });
});
