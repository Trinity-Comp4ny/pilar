import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { useNovaVersao } from "./useNovaVersao";

const info = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { info } }));

const captureMessage = vi.hoisted(() => vi.fn());
vi.mock("@/lib/monitoring", () => ({ monitoring: { captureMessage } }));

// SPEC 152: o aviso consulta as novidades publicadas para dizer quantas vieram.
const rpc = vi.hoisted(() => vi.fn());
const getSession = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc, auth: { getSession } } }));

function resposta(headers: Record<string, string>, body: unknown) {
  return {
    ok: true,
    status: 200,
    headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
    json: () => Promise.resolve(body),
  };
}

function servidorRespondendo(release: string) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(resposta({ "content-type": "application/json" }, { release })));
}

beforeEach(() => {
  info.mockClear();
  captureMessage.mockClear();
  rpc.mockReset();
  rpc.mockResolvedValue({ data: null, error: { message: "falhou" } });
  getSession.mockResolvedValue({ data: { session: { access_token: "jwt" } } });
  vi.stubGlobal("__SENTRY_RELEASE__", "sha-do-bundle");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useNovaVersao", () => {
  it("avisa quando o servidor já está servindo outro release", async () => {
    servidorRespondendo("sha-mais-nova");
    renderHook(() => useNovaVersao());

    await waitFor(() => expect(info).toHaveBeenCalledTimes(1));
    expect(info.mock.calls[0][0]).toBe("Nova versão disponível");
    // Sem duration finita o aviso desapareceria antes de a pessoa reagir.
    expect(info.mock.calls[0][1]).toMatchObject({ duration: Infinity });
  });

  it("diz quantas novidades vieram quando a release do servidor já foi publicada", async () => {
    servidorRespondendo("abc1234def5678");
    const item = (id: string) => ({ id, texto: "x", impacto: "melhoria", modulo: null, voce_pediu: false });
    rpc.mockResolvedValue({
      data: {
        visto_ate: null,
        releases: [
          {
            id: "r1",
            sha: "abc1234def5678",
            titulo: "Atualização",
            versao: null,
            publicada_em: "2026-11-10T12:00:00Z",
            nova: true,
            itens: [item("a"), item("b")],
          },
        ],
      },
      error: null,
    });
    renderHook(() => useNovaVersao());

    await waitFor(() => expect(info).toHaveBeenCalledTimes(1));
    expect(info.mock.calls[0][0]).toBe("Nova versão com 2 novidades");
  });

  it("fica calado quando o release do servidor é o mesmo do bundle", async () => {
    servidorRespondendo("sha-do-bundle");
    renderHook(() => useNovaVersao());

    await new Promise((r) => setTimeout(r, 20));
    expect(info).not.toHaveBeenCalled();
  });

  it("não checa nada em desenvolvimento", async () => {
    vi.stubGlobal("__SENTRY_RELEASE__", "dev");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    renderHook(() => useNovaVersao());

    await new Promise((r) => setTimeout(r, 20));
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
  });

  it("reporta em vez de morrer calado quando vem HTML no lugar do JSON", async () => {
    // Foi o que um curl em produção devolveu: o rewrite do SPA responde o
    // index.html com 200 quando o arquivo não existe, e um JSON.parse quebrado
    // no catch deixaria o aviso morto sem ninguém saber.
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(resposta({ "content-type": "text/html; charset=utf-8" }, {})));
    renderHook(() => useNovaVersao());

    await waitFor(() => expect(captureMessage).toHaveBeenCalledTimes(1));
    expect(captureMessage.mock.calls[0][0]).toContain("version.json");
    expect(captureMessage.mock.calls[0][1]).toBe("warning");
    expect(info).not.toHaveBeenCalled();
  });

  it("engole falha de rede sem avisar nada", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    renderHook(() => useNovaVersao());

    await new Promise((r) => setTimeout(r, 20));
    expect(info).not.toHaveBeenCalled();
  });

  it("avisa uma vez só, mesmo com a aba voltando várias vezes", async () => {
    servidorRespondendo("sha-mais-nova");
    renderHook(() => useNovaVersao());
    await waitFor(() => expect(info).toHaveBeenCalledTimes(1));

    document.dispatchEvent(new Event("visibilitychange"));
    document.dispatchEvent(new Event("visibilitychange"));

    await new Promise((r) => setTimeout(r, 20));
    expect(info).toHaveBeenCalledTimes(1);
  });

  it("sem conseguir ler as novidades, cai no aviso genérico", async () => {
    servidorRespondendo("sha-mais-nova");
    rpc.mockRejectedValue(new Error("rede"));
    renderHook(() => useNovaVersao());

    await waitFor(() => expect(info).toHaveBeenCalledTimes(1));
    expect(info.mock.calls[0][0]).toBe("Nova versão disponível");
  });

  it("sem sessão do Supabase, avisa sem chamar a RPC restrita (PILAR-7T)", async () => {
    servidorRespondendo("sha-mais-nova");
    getSession.mockResolvedValue({ data: { session: null } });
    renderHook(() => useNovaVersao());

    await waitFor(() => expect(info).toHaveBeenCalledTimes(1));
    expect(info.mock.calls[0][0]).toBe("Nova versão disponível");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("o botão Recarregar recarrega a página", async () => {
    servidorRespondendo("sha-mais-nova");
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    renderHook(() => useNovaVersao());

    await waitFor(() => expect(info).toHaveBeenCalledTimes(1));
    info.mock.calls[0][1].action.onClick();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("com novidades publicadas, o botão principal leva para /novidades e o outro recarrega", async () => {
    servidorRespondendo("sha-mais-nova");
    rpc.mockResolvedValue({
      data: {
        visto_ate: null,
        releases: [
          {
            id: "r1",
            sha: "sha-mais-nova",
            titulo: "Release",
            versao: null,
            publicada_em: "2026-11-17T00:00:00Z",
            nova: true,
            itens: [{ id: "i1", texto: "Algo novo", impacto: "melhoria", modulo: null, voce_pediu: false }],
          },
        ],
      },
      error: null,
    });
    const reload = vi.fn();
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload, assign });
    renderHook(() => useNovaVersao());

    await waitFor(() => expect(info).toHaveBeenCalledTimes(1));
    const opcoes = info.mock.calls[0][1];
    expect(opcoes.action.label).toBe("Ver novidades");
    opcoes.action.onClick();
    expect(assign).toHaveBeenCalledWith("/novidades");
    expect(opcoes.cancel.label).toBe("Recarregar");
    opcoes.cancel.onClick();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
