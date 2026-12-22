import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import type { ProjetoDisciplinaDB } from "@/types/projetos";
import { ContratoXExecucao } from "./ContratoXExecucao";

const h = vi.hoisted(() => ({
  revisoes: [] as unknown[],
  causa: vi.fn(),
  limite: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/pages/projetos/hooks/useRevisoesDoProjeto", () => ({
  useRevisoesDoProjeto: () => ({ data: h.revisoes, isPending: false, error: null }),
  useDefinirCausa: () => ({ mutateAsync: h.causa, isPending: false }),
  useDefinirRevisoesIncluidas: () => ({ mutateAsync: h.limite, isPending: false }),
}));

const DISCIPLINAS = [
  { id: "d1", nome: "Estrutural", data_fim: "2027-01-15", data_fim_real: null, revisoes_incluidas: 1 },
  { id: "d2", nome: "Elétrico", data_fim: null, data_fim_real: null },
] as ProjetoDisciplinaDB[];
const rev = (id: string, causa: string | null, motivo: string) => ({
  id,
  disciplinaId: "d1",
  motivo,
  causa,
  solicitadaEm: "2026-11-18",
  concluidaEm: null,
});
const onPreparar = vi.fn();
const abrir = (props: Partial<ComponentProps<typeof ContratoXExecucao>> = {}) =>
  render(
    <ContratoXExecucao projetoId="p1" disciplinas={DISCIPLINAS} canEdit onPrepararAditivo={onPreparar} {...props} />
  );

beforeEach(() => {
  vi.clearAllMocks();
  h.revisoes = [rev("r1", "interno", "cota errada"), rev("r2", "cliente", "vão novo na sala")];
  h.causa.mockResolvedValue(undefined);
  h.limite.mockResolvedValue(undefined);
});

describe("ContratoXExecucao", () => {
  it("compara revisões feitas com as incluídas e soma as causas", () => {
    abrir();
    expect(screen.getByText("2 de 1")).toBeInTheDocument();
    expect(screen.getByText("Além do contrato")).toBeInTheDocument();
    expect(screen.getByText("Limite não informado")).toBeInTheDocument();
    expect(screen.queryByText("Sem causa definida")).not.toBeInTheDocument();
  });

  it("pedido do cliente vira aditivo já preenchido", () => {
    abrir();
    fireEvent.click(screen.getByText("Estrutural"));
    expect(screen.getAllByRole("button", { name: "Preparar aditivo" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Preparar aditivo" }));
    expect(onPreparar).toHaveBeenCalledWith({
      disciplinaId: "d1",
      descricao: "Revisão adicional: Estrutural",
      motivo: "vão novo na sala (solicitada em 18/11/2026)",
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("classifica a causa e avisa quando falha", async () => {
    h.causa.mockRejectedValueOnce(new Error("x"));
    abrir();
    fireEvent.click(screen.getByText("Estrutural"));
    const grupo = screen.getByRole("radiogroup", { name: "Causa da revisão 2" });
    fireEvent.click(within(grupo).getByRole("radio", { name: "Terceiro" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    expect(h.causa).toHaveBeenCalledWith({ revisaoId: "r2", causa: "terceiro" });
  });

  it("muda ou limpa o limite; valor inválido não salva; falha mantém aberto", async () => {
    abrir();
    fireEvent.click(screen.getByText("Estrutural"));
    const campo = screen.getByLabelText("Revisões incluídas no contrato");
    fireEvent.change(campo, { target: { value: "120" } });
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
    fireEvent.change(campo, { target: { value: "" } });
    h.limite.mockRejectedValueOnce(new Error("x"));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalled());
    expect(h.limite).toHaveBeenLastCalledWith({ disciplinaId: "d1", incluidas: null });
  });

  it("sem revisão explica; sem mudança só fecha; sem disciplina não ocupa a tela", () => {
    const { unmount } = abrir({ onPrepararAditivo: undefined });
    fireEvent.click(screen.getByText("Elétrico"));
    expect(screen.getByText(/Nenhuma revisão registrada/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(h.limite).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    unmount();
    expect(abrir({ disciplinas: [] }).container).toBeEmptyDOMElement();
  });
});
