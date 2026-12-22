import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ProjetoDisciplinaDB } from "@/types/projetos";
import { AtualizacaoAoCliente } from "./AtualizacaoAoCliente";

const h = vi.hoisted(() => ({
  evidencias: { isPending: false, data: new Map() as Map<string, unknown> | undefined },
  atual: { isPending: false, data: undefined as unknown },
  salvar: vi.fn(),
  retirar: vi.fn(),
  pedir: vi.fn(),
  edita: true,
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: () => h.edita }) }));
vi.mock("@/hooks/useConfirmacoes", () => ({
  useEvidencias: () => h.evidencias,
  usePedirConfirmacao: () => ({ mutateAsync: h.pedir, isPending: false }),
}));
vi.mock("@/pages/projetos/hooks/useAtualizacoesCliente", () => ({
  useAtualizacoesCliente: () => h.atual,
  useSalvarAtualizacao: () => ({ mutateAsync: h.salvar, isPending: false }),
  useRetirarAtualizacao: () => ({ mutateAsync: h.retirar }),
}));

const DISCIPLINAS = [
  { id: "d1", nome: "Estrutural", status: "Concluído" },
  { id: "d2", nome: "Elétrico", status: "Em Andamento" },
] as ProjetoDisciplinaDB[];
const SUGESTAO = "Concluída: Estrutural.\nElétrico: situação ainda não confirmada pela equipe.";
const publicada = (id: string, texto: string, retirada_em: string | null = null) => ({
  id,
  texto,
  publicada_em: "2026-12-18T19:00:00Z",
  publicada_por_nome: "Ana Ribeiro",
  retirada_em,
});
const abrir = (disciplinas = DISCIPLINAS) => render(<AtualizacaoAoCliente projetoId="p1" disciplinas={disciplinas} />);
const revisar = () => fireEvent.click(screen.getByRole("button", { name: "Revisar e publicar" }));
const campo = () => screen.getByLabelText<HTMLTextAreaElement>("Texto ao cliente");

beforeEach(() => {
  vi.clearAllMocks();
  h.edita = true;
  h.evidencias = { isPending: false, data: new Map() };
  h.atual = { isPending: false, data: { rascunho: null, publicadas: [] } };
  for (const f of [h.salvar, h.retirar, h.pedir]) f.mockResolvedValue(undefined);
});

describe("AtualizacaoAoCliente", () => {
  it("mostra a cobertura e publica o texto revisado", async () => {
    abrir();
    expect(screen.getByText("1 de 2 disciplinas iniciadas com situação confirmada")).toBeInTheDocument();
    revisar();
    expect(campo().value).toBe(SUGESTAO);
    fireEvent.change(campo(), { target: { value: "Texto meu" } });
    fireEvent.click(screen.getByRole("button", { name: "Publicar no portal" }));
    await waitFor(() => expect(h.salvar).toHaveBeenCalledWith({ texto: "Texto meu", publicar: true }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("rascunho guardado volta como estava e pode ser refeito; falha mantém aberto", async () => {
    h.atual = { isPending: false, data: { rascunho: { texto: "Guardado" }, publicadas: [] } };
    h.salvar.mockRejectedValue(new Error("x"));
    abrir();
    expect(screen.getByText(/Há um rascunho guardado/)).toBeInTheDocument();
    revisar();
    expect(campo().value).toBe("Guardado");
    fireEvent.click(screen.getByRole("button", { name: "Refazer com a situação de hoje" }));
    expect(campo().value).toBe(SUGESTAO);
    fireEvent.click(screen.getByRole("button", { name: "Guardar rascunho" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith("Rascunho não guardado", expect.anything()));
    expect(h.salvar).toHaveBeenCalledWith({ texto: SUGESTAO, publicar: false });
    fireEvent.click(screen.getByRole("button", { name: "Publicar no portal" }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith("Atualização não publicada", expect.anything()));
    expect(campo()).toBeInTheDocument();
  });

  it("pede confirmação à equipe sem sair do texto", async () => {
    h.pedir.mockRejectedValueOnce(new Error("x"));
    abrir();
    revisar();
    const botao = screen.getByRole("button", { name: "Pedir confirmação de Elétrico" });
    fireEvent.click(botao);
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    fireEvent.click(botao);
    expect(await screen.findByText("Pedido enviado")).toBeInTheDocument();
    expect(h.pedir).toHaveBeenCalledWith("d2");
  });

  it("retira do portal com confirmação e mostra as anteriores", async () => {
    h.atual = {
      isPending: false,
      data: { rascunho: null, publicadas: [publicada("a2", "Nova"), publicada("a1", "Velha", "2026-12-19T10:00:00Z")] },
    };
    h.retirar.mockRejectedValueOnce(new Error("x"));
    abrir();
    expect(screen.queryByText("Velha")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver as 2 últimas" }));
    expect(screen.getByText(/retirada em/)).toBeInTheDocument();
    for (const aviso of [h.toast.error, h.toast.success]) {
      fireEvent.click(screen.getByRole("button", { name: "Retirar do portal" }));
      fireEvent.click(await screen.findByRole("button", { name: "Retirar" }));
      await waitFor(() => expect(aviso).toHaveBeenCalled());
      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    }
    expect(h.retirar).toHaveBeenCalledWith("a2");
  });

  it("sem permissão só lê; carregando, com erro e sem disciplina", () => {
    h.edita = false;
    const { unmount } = abrir();
    expect(screen.queryByRole("button", { name: "Revisar e publicar" })).not.toBeInTheDocument();
    unmount();
    h.edita = true;
    const vazio = abrir([]);
    expect(screen.getByText("Nenhuma disciplina iniciada ainda.")).toBeInTheDocument();
    vazio.unmount();
    h.evidencias = { isPending: false, data: undefined };
    const falha = abrir();
    expect(screen.getByText(/Não foi possível carregar/)).toBeInTheDocument();
    falha.unmount();
    h.evidencias = { isPending: true, data: undefined };
    abrir();
    expect(screen.queryByRole("region", { name: "Atualização ao cliente" })).not.toBeInTheDocument();
  });
});
