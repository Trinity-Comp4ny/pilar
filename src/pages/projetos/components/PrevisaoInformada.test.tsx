import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import type { Evidencia } from "@/hooks/useConfirmacoes";
import type { DisciplinaResponsavel } from "@/types/projetos";
import { PrevisaoInformada } from "./PrevisaoInformada";

const h = vi.hoisted(() => ({ aplicar: vi.fn(), toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/hooks/useConfirmacoes", () => ({
  useAplicarPrevisao: () => ({ mutateAsync: h.aplicar, isPending: false }),
}));

const disc = (id: string, nome: string, etapa: number, inicio: string, fim: string, status = "Não Iniciado") =>
  ({ id, disciplina: nome, etapa, data_inicio: inicio, data_previsao: fim, status }) as DisciplinaResponsavel;
const DISCIPLINAS = [
  disc("d1", "Elétrico", 1, "2098-01-06", "2098-01-17", "Em Andamento"),
  disc("d2", "Compatibilização", 2, "2098-01-20", "2098-01-24"),
];
const evidencia = (extra: Partial<Evidencia> = {}) =>
  new Map([
    [
      "d1",
      { confirmacao_id: "c1", previsao: "2098-01-24", confirmado_por: "Rafael Mendes", confirmado_em: null, ...extra },
    ],
  ]) as unknown as Map<string, Evidencia>;

const onAbrirEscopo = vi.fn();
const abrir = (props: Partial<ComponentProps<typeof PrevisaoInformada>> = {}) =>
  render(
    <PrevisaoInformada
      disciplinas={DISCIPLINAS}
      evidencias={evidencia()}
      contrato="2098-01-24"
      canEdit
      onAbrirEscopo={onAbrirEscopo}
      {...props}
    />
  );

beforeEach(() => {
  vi.clearAllMocks();
  h.aplicar.mockResolvedValue(undefined);
});

describe("PrevisaoInformada", () => {
  it("mostra o contrato, a entrega prevista e a previsão à espera de decisão", () => {
    abrir();
    expect(screen.getByText("Prazo do contrato")).toBeInTheDocument();
    expect(screen.getByText("sem folga")).toBeInTheDocument();
    expect(screen.getByText(/Informada por Rafael Mendes/)).toBeInTheDocument();
  });

  it("o impacto lista quem é empurrado, avisa do contrato e aplica tudo junto", async () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Ver impacto" }));
    const painel = screen.getByRole("dialog");
    expect(within(painel).getByText("Compatibilização")).toBeInTheDocument();
    expect(within(painel).getByText(/dias úteis depois do contrato/)).toBeInTheDocument();
    fireEvent.click(within(painel).getByRole("button", { name: "Abrir escopo e aditivos" }));
    expect(onAbrirEscopo).toHaveBeenCalled();
    fireEvent.click(within(painel).getByRole("button", { name: "Aplicar como previsão" }));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalled());
    expect(h.aplicar).toHaveBeenCalledWith({
      confirmacaoId: "c1",
      sucessoras: [expect.objectContaining({ id: "d2" })],
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("falha avisa e mantém o painel; Manter datas fecha sem gravar", async () => {
    h.aplicar.mockRejectedValue(new Error("x"));
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Ver impacto" }));
    fireEvent.click(screen.getByRole("button", { name: "Aplicar como previsão" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Manter datas" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("só quem edita aplica; sem impacto diz que ninguém muda e a entrega segue", () => {
    abrir({
      canEdit: false,
      contrato: "2098-03-31",
      evidencias: evidencia({ previsao: "2098-01-16", confirmado_por: null as never, confirmado_em: "2026-12-20" }),
    });
    expect(screen.getByText(/folga de/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver impacto" }));
    expect(screen.getByText("Nenhuma outra disciplina muda de data.")).toBeInTheDocument();
    expect(screen.getByText(/segue em/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Aplicar como previsão" })).toBeDisabled();
  });

  it("previsão já aplicada, igual à data ou projeto concluído não pede nada", () => {
    abrir({
      evidencias: evidencia({ previsao_aplicada: true }),
      disciplinas: DISCIPLINAS.map((d) => ({ ...d, status: "Concluído" })),
    });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText("Prazo do contrato")).not.toBeInTheDocument();
  });
});
