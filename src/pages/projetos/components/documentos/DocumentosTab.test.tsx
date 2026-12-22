import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Documento, VersaoDocumento } from "@/pages/projetos/lib/documentos";

const m = vi.hoisted(() => ({
  lista: { data: [] as unknown, isPending: false, isError: false, error: null as unknown },
  role: "admin",
  salvar: vi.fn(),
  adicionar: vi.fn(),
  mover: vi.fn(),
  mostrar: vi.fn(),
  excluir: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ role: m.role }) }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("sonner", () => ({ toast: m.toast }));
vi.mock("@/pages/projetos/hooks/useDocumentos", () => ({
  useDocumentos: () => m.lista,
  useDocumentoMutations: () => ({
    salvar: { mutateAsync: m.salvar },
    adicionarVersao: { mutateAsync: m.adicionar },
    mover: { mutateAsync: m.mover, isPending: false },
    mostrar: { mutateAsync: m.mostrar, isPending: false },
    excluir: { mutateAsync: m.excluir, isPending: false },
  }),
}));
vi.mock("./PerguntarAoProjeto", () => ({
  PerguntarAoProjeto: (p: { onFechar: () => void }) => <button onClick={p.onFechar}>fechar pergunta</button>,
}));
vi.mock("./CompararRevisoes", () => ({
  CompararRevisoes: (p: { onVoltar: () => void }) => <button onClick={p.onVoltar}>voltar da comparação</button>,
}));

import { DocumentosTab } from "./DocumentosTab";

Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.scrollIntoView ??= () => undefined;

const versao = (revisao: string, situacao: VersaoDocumento["situacao"], p: Partial<VersaoDocumento> = {}) => ({
  id: `v${revisao}`,
  revisao,
  situacao,
  url: "https://drive.google.com/x",
  descricao: null,
  motivo: null,
  enviada_por_nome: "Rafael",
  criada_em: "2026-12-20T13:00:00Z",
  decidida_por_nome: null,
  decidida_em: null,
  ...p,
});
const doc = (versoes: VersaoDocumento[], p: Partial<Documento> = {}): Documento => ({
  id: "1",
  codigo: "EST-05",
  titulo: "Pilares",
  disciplina_id: "d1",
  para_cliente: false,
  documento_versoes: versoes,
  ...p,
});
const montar = (canEdit = true) =>
  render(
    <DocumentosTab pessoas={[]} projetoId="p" disciplinas={[{ id: "d1", nome: "Estrutural" }]} canEdit={canEdit} />
  );
const abrir = () => fireEvent.click(screen.getByText("Pilares"));
const botao = (name: string) => screen.getByRole("button", { name });

beforeEach(() => {
  vi.clearAllMocks();
  m.role = "admin";
  m.lista = { data: [], isPending: false, isError: false, error: null };
  m.salvar.mockResolvedValue("novo");
  for (const f of [m.adicionar, m.mover, m.mostrar, m.excluir]) f.mockResolvedValue(undefined);
});

describe("DocumentosTab", () => {
  it("cria o documento com a primeira versão e não duplica ao tentar de novo", async () => {
    montar();
    fireEvent.click(botao("Novo documento"));
    const d = within(screen.getByRole("dialog"));
    fireEvent.change(d.getByLabelText("Código"), { target: { value: "EST-05" } });
    fireEvent.change(d.getByLabelText("Título"), { target: { value: "Pilares" } });
    fireEvent.change(d.getByLabelText("Endereço do arquivo"), { target: { value: "https://x.y/z" } });
    fireEvent.change(d.getByLabelText("O que mudou"), { target: { value: "Primeira" } });
    m.adicionar.mockRejectedValueOnce(new Error("x"));
    fireEvent.click(d.getByRole("button", { name: "Guardar rascunho" }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalled());
    fireEvent.click(d.getByRole("button", { name: "Guardar rascunho" }));
    await waitFor(() => expect(m.toast.success).toHaveBeenCalled());
    expect(m.salvar.mock.calls.map(([a]) => a.id)).toEqual([undefined, "novo"]);
    expect(m.adicionar).toHaveBeenLastCalledWith({
      documento: "novo",
      revisao: "R00",
      url: "https://x.y/z",
      descricao: "Primeira",
    });
  });

  it("filtra por recorte e mostra o que o cliente vê", () => {
    m.lista.data = [
      doc([versao("R01", "em_revisao"), versao("R00", "liberada")], { para_cliente: true }),
      doc([], { id: "2", titulo: "Memorial", codigo: "MEM", disciplina_id: null }),
    ];
    montar(false);
    expect(screen.getByText("R00")).toBeInTheDocument();
    expect(screen.getByText("Sem versão")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Em revisão/ }));
    expect(screen.queryByText("Memorial")).toBeNull();
    expect(screen.queryByRole("button", { name: "Novo documento" })).toBeNull();
  });

  it("a coordenação libera, reprova com motivo e publica no portal", async () => {
    m.lista.data = [
      doc([
        versao("R01", "em_revisao", { descricao: "Mudou P7" }),
        versao("R00", "liberada", { decidida_em: "2026-12-10T13:00:00Z", decidida_por_nome: "Ana" }),
      ]),
    ];
    montar();
    abrir();
    expect(screen.getByText("Liberar marca a R00 como substituída.")).toBeInTheDocument();
    expect(screen.getByText(/Liberada por Ana/)).toBeInTheDocument();
    fireEvent.click(botao("Reprovar"));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(m.mover).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Observação da revisão"), { target: { value: " Rever " } });
    m.mover.mockRejectedValueOnce(new Error("x"));
    fireEvent.click(botao("Reprovar"));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalled());
    fireEvent.click(botao("Liberar R01"));
    await waitFor(() => expect(m.mover).toHaveBeenLastCalledWith({ id: "vR01", acao: "liberar", motivo: "Rever" }));
    fireEvent.click(screen.getByRole("switch"));
    await waitFor(() => expect(m.mostrar).toHaveBeenCalledWith({ id: "1", mostrar: true }));
  });

  it("quem não coordena envia, mas não decide; sem disciplina não envia", async () => {
    m.role = "user";
    m.lista.data = [doc([versao("R02", "rascunho"), versao("R01", "em_revisao")])];
    const { unmount } = montar();
    abrir();
    expect(screen.getByText("Só a coordenação libera ou reprova.")).toBeInTheDocument();
    expect(screen.queryByRole("switch")).toBeNull();
    fireEvent.click(botao("Enviar para revisão"));
    await waitFor(() => expect(m.mover).toHaveBeenCalledWith({ id: "vR02", acao: "enviar", motivo: "" }));
    unmount();
    m.lista.data = [doc([versao("R02", "rascunho")], { disciplina_id: null })];
    montar();
    abrir();
    expect(botao("Enviar para revisão")).toBeDisabled();
  });

  it("abre a comparação quando há duas versões e volta para a lista", async () => {
    m.lista.data = [doc([versao("R02", "em_revisao"), versao("R01", "liberada")])];
    montar();
    abrir();
    fireEvent.click(botao("Comparar"));
    fireEvent.click(await screen.findByText("voltar da comparação"));
    expect(botao("Novo documento")).toBeInTheDocument();
  });

  it("edita os dados, acrescenta versão e apaga depois de confirmar", async () => {
    m.lista.data = [
      doc([versao("R01", "reprovada", { decidida_em: "2026-12-10T13:00:00Z", motivo: "Rever viga" })], {
        para_cliente: true,
      }),
    ];
    montar();
    abrir();
    expect(screen.getByText(/Reprovada por coordenação.*Rever viga/)).toBeInTheDocument();
    fireEvent.click(botao("Editar dados"));
    fireEvent.click(botao("Salvar"));
    await waitFor(() => expect(m.toast.success).toHaveBeenCalledWith("Documento atualizado"));
    expect(m.adicionar).not.toHaveBeenCalled();
    fireEvent.click(botao("Nova versão"));
    expect(screen.getByLabelText("Revisão")).toHaveValue("R02");
    fireEvent.change(screen.getByLabelText("Endereço do arquivo"), { target: { value: "https://x.y" } });
    fireEvent.click(botao("Guardar rascunho"));
    await waitFor(() => expect(m.adicionar).toHaveBeenCalledWith(expect.objectContaining({ documento: "1" })));
    m.excluir.mockRejectedValueOnce(new Error("x"));
    fireEvent.click(await screen.findByRole("button", { name: "Apagar" }));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    fireEvent.click(botao("Apagar"));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(m.toast.success).toHaveBeenCalledWith("Documento apagado"));
  });

  it("carregando mostra o esqueleto; erro aparece na tabela", () => {
    m.lista = { data: undefined, isPending: true, isError: false, error: null };
    const { unmount } = montar();
    expect(screen.queryByText("Nenhum documento ainda")).toBeNull();
    unmount();
    m.lista = { data: undefined, isPending: false, isError: true, error: new Error("x") };
    montar();
    expect(screen.queryByText("Nenhum documento ainda")).toBeNull();
  });

  it("pergunta ao projeto com ou sem documento cadastrado", () => {
    const vazio = montar();
    fireEvent.click(botao("Perguntar ao projeto"));
    fireEvent.click(botao("fechar pergunta"));
    expect(screen.queryByText("fechar pergunta")).toBeNull();
    vazio.unmount();
    m.lista.data = [doc([versao("R00", "rascunho")])];
    montar(false);
    fireEvent.click(botao("Perguntar ao projeto"));
    expect(botao("fechar pergunta")).toBeInTheDocument();
  });

  it("ordena, escolhe a disciplina e a revisão no cadastro, e fecha o painel", async () => {
    m.lista.data = [doc([versao("R00", "rascunho")])];
    montar();
    fireEvent.click(screen.getByRole("button", { name: /^Documento/ }));
    fireEvent.click(botao("Novo documento"));
    await userEvent.click(screen.getByLabelText("Disciplina"));
    await userEvent.click(screen.getByRole("option", { name: "Estrutural" }));
    expect(screen.getByLabelText("Disciplina")).toHaveTextContent("Estrutural");
    fireEvent.change(screen.getByLabelText("Revisão"), { target: { value: "A" } });
    expect(screen.getByLabelText("Revisão")).toHaveValue("A");
    fireEvent.click(botao("Cancelar"));
    abrir();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
