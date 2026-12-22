import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Proposta } from "@/hooks/usePropostas";

/** Retorno do cliente (SPEC 180): sugerir, abrir o canal e registrar o que aconteceu. */

const h = vi.hoisted(() => ({
  tabelas: {} as Record<string, unknown>,
  erro: null as unknown,
  inserir: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (tabela: string) => {
      const fim = () => Promise.resolve({ data: h.tabelas[tabela] ?? null, error: h.erro });
      const c: Record<string, unknown> = {
        select: () => c,
        eq: () => c,
        order: fim,
        single: fim,
        insert: (linha: unknown) => {
          h.inserir(linha);
          return Promise.resolve({ error: h.erro });
        },
        then: (ok: (v: unknown) => unknown, ruim: (e: unknown) => unknown) => fim().then(ok, ruim),
      };
      return c;
    },
  },
}));
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

import { useRetornosDaProposta, useRetornosDasPropostas } from "../hooks/useRetornos";
import { RetornoDoCliente } from "./RetornoDoCliente";

const HOJE = "2026-12-14";
const proposta = {
  id: "p1",
  empresa_id: "e1",
  titulo: "Retrofit",
  lead_id: "l1",
  cliente_id: null,
  validade: "2026-12-30",
  status: "enviada",
} as Proposta;
const linha = (extra: object = {}) => ({
  proposta_id: "p1",
  enviada_em: "2026-12-09T12:00:00Z",
  contatos: 0,
  respondida_em: null,
  retorno_em: HOJE,
  ...extra,
});

const env = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
};
const montar = (props: object = {}) => {
  render(<RetornoDoCliente proposta={proposta} hoje={HOJE} canEdit {...props} />, { wrapper: env() });
  return userEvent.setup();
};

beforeEach(() => {
  vi.clearAllMocks();
  h.erro = null;
  h.tabelas = {
    propostas_retorno: [linha()],
    proposta_retornos: [],
    leads: { nome: "Ana Lima", email: "ana@cliente.test", contato: "(14) 99999-8888" },
  };
});

describe("RetornoDoCliente", () => {
  it("traz a mensagem pronta e registra o contato pelo canal aberto", async () => {
    const user = montar();
    await user.click(await screen.findByRole("button", { name: "Retomar contato" }));
    const email = await screen.findByRole("link", { name: /Abrir no e-mail/ });
    expect((screen.getByLabelText("Mensagem") as HTMLTextAreaElement).value).toContain("Olá, Ana");
    expect(screen.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute(
      "href",
      expect.stringContaining("wa.me/5514999998888")
    );
    email.addEventListener("click", (e) => e.preventDefault());
    await user.click(email);
    await user.click(screen.getByRole("button", { name: "Já enviei, registrar" }));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith("Contato registrado"));
    expect(h.inserir).toHaveBeenCalledWith(
      expect.objectContaining({ proposta_id: "p1", empresa_id: "e1", tipo: "contato", canal: "email" })
    );
  });

  it("o texto editado não é trocado pelo rascunho", async () => {
    const user = montar({ abrirContato: true });
    const campo = await screen.findByLabelText("Mensagem");
    await user.clear(campo);
    await user.type(campo, "Oi, Ana");
    expect(campo).toHaveValue("Oi, Ana");
  });

  it("resposta precisa de texto e falha ao gravar fica na tela", async () => {
    const user = montar();
    await user.click(await screen.findByRole("button", { name: "Registrar resposta" }));
    const enviar = screen.getAllByRole("button", { name: "Registrar resposta" }).at(-1) as HTMLElement;
    expect(enviar).toBeDisabled();
    await user.type(screen.getByLabelText("O que o cliente disse"), "Fecha na sexta");
    h.erro = { message: "x", code: "42501" };
    await user.click(enviar);
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    expect(screen.getByLabelText("O que o cliente disse")).toHaveValue("Fecha na sexta");
  });

  it("sem telefone nem e-mail avisa; copiar segue disponível", async () => {
    h.tabelas.leads = { nome: "Ana", email: null, contato: null };
    const user = montar({ abrirContato: true });
    expect(await screen.findByText(/não tem telefone nem e-mail/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Copiar/ }));
    expect(await screen.findByText("Copiada")).toBeInTheDocument();
  });

  it("respondida mostra o histórico e não sugere insistir", async () => {
    h.tabelas.propostas_retorno = [linha({ respondida_em: "2026-12-13", retorno_em: null })];
    h.tabelas.proposta_retornos = [
      { id: "1", tipo: "resposta", canal: "telefone", texto: "Quer parcelar", created_at: "2026-12-13T12:00:00Z" },
      { id: "2", tipo: "contato", canal: "whatsapp", texto: "", created_at: "2026-12-12T12:00:00Z" },
    ];
    montar();
    expect(await screen.findByText("Quer parcelar")).toBeInTheDocument();
    expect(screen.getByText(/Contato feito, WhatsApp/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retomar contato" })).not.toBeInTheDocument();
  });

  it("quem só lê não registra", async () => {
    montar({ canEdit: false, abrirContato: true });
    expect(await screen.findByText("Primeiro retorno sugerido para hoje.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("falha de leitura chega como erro, não como lista vazia", async () => {
    h.erro = new Error("rede");
    const { result } = renderHook(() => [useRetornosDasPropostas(), useRetornosDaProposta("p1")] as const, {
      wrapper: env(),
    });
    await act(async () => {});
    await waitFor(() => expect(result.current[0].isError && result.current[1].isError).toBe(true));
  });
});
