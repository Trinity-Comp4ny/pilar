import type { ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ANEXO_URL_TTL_S,
  enviarAnexoChamado,
  useEventosChamado,
  useReaberturasChamados,
  urlAnexoChamado,
  useAtualizarAtendimento,
  useMensagensChamado,
  useMeusChamados,
  useResponderChamado,
} from "./useChamados";

const h = vi.hoisted(() => ({
  resultado: { data: [] as unknown, error: null as unknown },
  from: vi.fn(),
  rpc: vi.fn(),
  eq: vi.fn(),
  update: vi.fn(),
  signed: vi.fn(),
  upload: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => {
  const builder: Record<string, unknown> = {};
  for (const m of ["select", "order", "single", "limit"]) builder[m] = () => builder;
  builder.eq = (...a: unknown[]) => (h.eq(...a), builder);
  builder.update = (...a: unknown[]) => (h.update(...a), builder);
  builder.then = (ok: (v: unknown) => unknown) => Promise.resolve(h.resultado).then(ok);
  return {
    supabase: {
      from: (t: string) => (h.from(t), builder),
      rpc: h.rpc,
      storage: { from: () => ({ createSignedUrl: h.signed, upload: h.upload }) },
    },
  };
});

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
  h.resultado = { data: [{ id: "c1" }], error: null };
});

describe("useChamados", () => {
  it("lista só os chamados do próprio autor", async () => {
    const { result } = renderHook(() => useMeusChamados(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([{ id: "c1" }]));
    expect(h.from).toHaveBeenCalledWith("feature_suggestions");
    expect(h.eq).toHaveBeenCalledWith("created_by", "u1");
  });

  it("não busca mensagens sem chamado escolhido", () => {
    const { result } = renderHook(() => useMensagensChamado(null), { wrapper });
    expect(result.current.fetchStatus).toBe("idle");
    expect(h.from).not.toHaveBeenCalled();
  });

  it("busca a conversa do chamado e propaga o erro", async () => {
    h.resultado = { data: null, error: new Error("negado") };
    const { result } = renderHook(() => useMensagensChamado("c1"), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(h.eq).toHaveBeenCalledWith("chamado_id", "c1");
  });

  it("responde pela RPC, sem enviar autor nem papel", async () => {
    h.rpc.mockResolvedValue({ data: "m1", error: null });
    const { result } = renderHook(() => useResponderChamado(), { wrapper });
    await expect(result.current.mutateAsync({ chamadoId: "c1", conteudo: "oi", clientMsgId: "k1" })).resolves.toBe(
      "m1"
    );
    expect(h.rpc).toHaveBeenCalledWith("chamado_responder", {
      p_chamado_id: "c1",
      p_conteudo: "oi",
      p_visibilidade: "publica",
      p_anexos: [],
      p_client_msg_id: "k1",
    });
  });

  it("falha da RPC chega a quem chamou, para a tela manter o rascunho", async () => {
    h.rpc.mockResolvedValue({ data: null, error: new Error("sem rede") });
    const { result } = renderHook(() => useResponderChamado(), { wrapper });
    await expect(result.current.mutateAsync({ chamadoId: "c1", conteudo: "oi", clientMsgId: "k1" })).rejects.toThrow(
      "sem rede"
    );
  });

  it("atualiza o atendimento e falha quando o RLS não devolve linha", async () => {
    h.resultado = { data: null, error: new Error("0 rows") };
    const { result } = renderHook(() => useAtualizarAtendimento(), { wrapper });
    await expect(
      result.current.mutateAsync({ id: "c1", mudanca: { status_atendimento: "resolvido" } })
    ).rejects.toThrow("0 rows");
    expect(h.update).toHaveBeenCalledWith({ status_atendimento: "resolvido" });
  });

  it("gera URL assinada com expiração", async () => {
    h.signed.mockResolvedValue({ data: { signedUrl: "https://x/assinada" }, error: null });
    await expect(urlAnexoChamado("u1/a.png")).resolves.toBe("https://x/assinada");
    expect(h.signed).toHaveBeenCalledWith("u1/a.png", ANEXO_URL_TTL_S);
  });

  it("não busca eventos sem chamado e lê os do chamado escolhido", async () => {
    const { result: idle } = renderHook(() => useEventosChamado(null), { wrapper });
    expect(idle.current.fetchStatus).toBe("idle");
    const { result } = renderHook(() => useEventosChamado("c1"), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([{ id: "c1" }]));
    expect(h.from).toHaveBeenCalledWith("feature_suggestion_eventos");
    expect(h.eq).toHaveBeenCalledWith("chamado_id", "c1");
  });

  it("sobe o anexo na pasta de quem envia, no formato que a RPC aceita", async () => {
    h.upload.mockResolvedValue({ error: null });
    const anexo = await enviarAnexoChamado("u1", new File(["x"], "print.jpeg", { type: "image/jpeg" }));
    expect(anexo.path).toMatch(/^u1\/[0-9a-f-]{36}\.jpg$/);
    expect(h.upload).toHaveBeenCalledWith(anexo.path, expect.any(File), expect.objectContaining({ upsert: false }));
  });

  it("recusa anexo que não é imagem aceita ou passa de 5 MB, sem subir nada", async () => {
    await expect(enviarAnexoChamado("u1", new File(["x"], "a.gif", { type: "image/gif" }))).rejects.toThrow(/PNG/);
    const grande = new File(["x"], "a.png", { type: "image/png" });
    Object.defineProperty(grande, "size", { value: 6 * 1024 * 1024 });
    await expect(enviarAnexoChamado("u1", grande)).rejects.toThrow(/5 MB/);
    expect(h.upload).not.toHaveBeenCalled();
  });

  it("propaga o erro do storage", async () => {
    h.upload.mockResolvedValue({ error: new Error("cheio") });
    await expect(enviarAnexoChamado("u1", new File(["x"], "a.png", { type: "image/png" }))).rejects.toThrow("cheio");
  });

  it("lê só as reaberturas, e só quando habilitado", async () => {
    const { result: off } = renderHook(() => useReaberturasChamados(false), { wrapper });
    expect(off.current.fetchStatus).toBe("idle");
    const { result } = renderHook(() => useReaberturasChamados(true), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([{ id: "c1" }]));
    expect(h.from).toHaveBeenCalledWith("feature_suggestion_eventos");
    expect(h.eq).toHaveBeenCalledWith("reabertura", true);
  });
});
