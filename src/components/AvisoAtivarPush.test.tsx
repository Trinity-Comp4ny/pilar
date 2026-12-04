import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { CHAVE_ADIADO_PUSH, ESPERA_MS, AvisoAtivarPush } from "./AvisoAtivarPush";
import type { EstadoPush } from "@/hooks/usePushNotificacoes";

const h = vi.hoisted(() => ({
  estado: null as EstadoPush | null,
  mutate: vi.fn(),
  openSettings: vi.fn(),
  outroAviso: false,
}));

vi.mock("@/hooks/usePushNotificacoes", () => ({
  usePushEstado: () => ({ data: h.estado }),
  useAtivarPush: () => ({ mutate: h.mutate, isPending: false }),
}));
vi.mock("@/contexts/SettingsModalContext", () => ({ useSettingsModal: () => ({ openSettings: h.openSettings }) }));
vi.mock("@/lib/avisosCanto", () => ({ useTemAvisoNoCanto: () => h.outroAviso, useRegistrarAviso: () => undefined }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));

const pronto: EstadoPush = { suporte: "suportado", permissao: "default", endpoint: null, ativo: false };

function montarEsperar() {
  render(<AvisoAtivarPush />);
  act(() => {
    vi.advanceTimersByTime(ESPERA_MS);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  h.estado = pronto;
  h.mutate.mockReset();
  h.outroAviso = false;
});
afterEach(() => vi.useRealTimers());

describe("AvisoAtivarPush", () => {
  it("não pede logo na entrada: aparece depois da espera", () => {
    render(<AvisoAtivarPush />);
    expect(screen.queryByText("Receber avisos fora do Pilar")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(ESPERA_MS);
    });
    expect(screen.getByText("Receber avisos fora do Pilar")).toBeInTheDocument();
  });

  it("Ativar dispara o pedido de permissão", () => {
    montarEsperar();
    act(() => screen.getByRole("button", { name: "Ativar" }).click());
    expect(h.mutate).toHaveBeenCalledTimes(1);
  });

  it("Agora não some e lembra a escolha", () => {
    montarEsperar();
    act(() => screen.getByRole("button", { name: "Agora não" }).click());
    expect(screen.queryByText("Receber avisos fora do Pilar")).toBeNull();
    expect(Number(localStorage.getItem(CHAVE_ADIADO_PUSH))).toBeGreaterThan(0);
  });

  it("adiado há menos de duas semanas: não aparece", () => {
    localStorage.setItem(CHAVE_ADIADO_PUSH, String(Date.now() - 3 * 24 * 3600 * 1000));
    montarEsperar();
    expect(screen.queryByText("Receber avisos fora do Pilar")).toBeNull();
  });

  it("espera outro aviso sair do canto", () => {
    h.outroAviso = true;
    const { rerender } = render(<AvisoAtivarPush />);
    act(() => {
      vi.advanceTimersByTime(ESPERA_MS);
    });
    expect(screen.queryByText("Receber avisos fora do Pilar")).toBeNull();
    h.outroAviso = false;
    rerender(<AvisoAtivarPush />);
    expect(screen.getByText("Receber avisos fora do Pilar")).toBeInTheDocument();
  });

  it.each<[string, EstadoPush]>([
    ["já ativo", { ...pronto, ativo: true, endpoint: "https://x" }],
    ["bloqueado no navegador", { ...pronto, permissao: "denied" }],
    ["iPhone sem instalar", { ...pronto, suporte: "precisa-instalar" }],
    ["navegador sem suporte", { ...pronto, suporte: "nao-suportado" }],
    ["ambiente sem chave", { ...pronto, suporte: "nao-configurado" }],
  ])("não aparece quando %s", (_nome, estado) => {
    h.estado = estado;
    montarEsperar();
    expect(screen.queryByText("Receber avisos fora do Pilar")).toBeNull();
  });
});
