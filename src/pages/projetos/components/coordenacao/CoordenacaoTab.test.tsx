import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Apontamento } from "@/pages/projetos/lib/apontamentos";

const m = vi.hoisted(() => ({
  documentos: {
    data: [
      {
        id: "d9",
        codigo: "EST-05",
        documento_versoes: [{ id: "dv1", revisao: "R03", url: "https://x.y", situacao: "substituida" }],
      },
    ],
  },
  lista: { data: [] as unknown, isPending: false, isError: false, error: null as unknown },
  eventos: { data: [] as unknown, isPending: false, isError: false },
  salvar: vi.fn(),
  mover: vi.fn(),
  cobrar: vi.fn(),
  role: "admin",
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));
vi.mock("@/pages/projetos/hooks/useApontamentos", () => ({
  useApontamentos: () => m.lista,
  useApontamentoEventos: () => m.eventos,
  useApontamentoMutations: () => ({
    salvar: { mutateAsync: m.salvar, isPending: false },
    mover: { mutateAsync: m.mover, isPending: false },
    cobrar: { mutateAsync: m.cobrar, isPending: false },
  }),
}));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ role: m.role }) }));
vi.mock("@/pages/projetos/hooks/useDocumentos", () => ({ useDocumentos: () => m.documentos }));
vi.mock("./AtasDoProjeto", () => ({
  AtasDoProjeto: (p: { onAbrirApontamento: (id: string) => void }) => (
    <button onClick={() => p.onAbrirApontamento("a1")}>atas do projeto</button>
  ),
}));
vi.mock("sonner", () => ({ toast: m.toast }));

import { CoordenacaoTab } from "./CoordenacaoTab";

Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.scrollIntoView ??= () => undefined;

const ap = (numero: number, titulo: string, p: Partial<Apontamento> = {}): Apontamento => ({
  id: `a${numero}`,
  numero,
  titulo,
  descricao: null,
  categoria: "interferencia",
  prioridade: "media",
  situacao: "aberto",
  local: null,
  evidencia: null,
  responsavel_id: null,
  prazo: null,
  documento_versao_id: null,
  apontamento_disciplinas: [{ disciplina_id: "d1", respondida_em: null }],
  ...p,
});
const onAbrirEscopo = vi.fn();
const montar = (props: Partial<Parameters<typeof CoordenacaoTab>[0]> = {}) =>
  render(
    <CoordenacaoTab
      projetoId="p"
      disciplinas={[
        { id: "d1", nome: "Estrutural" },
        { id: "d2", nome: "Hidráulico" },
      ]}
      pessoas={[{ id: "pe1", nome: "Beatriz Rocha" }]}
      canEdit
      onAbrirEscopo={onAbrirEscopo}
      {...props}
    />
  );
const abrir = (titulo: string) => fireEvent.click(screen.getByText(titulo));

beforeEach(() => {
  vi.clearAllMocks();
  m.role = "admin";
  m.lista = { data: [], isPending: false, isError: false, error: null };
  m.eventos = { data: [], isPending: false, isError: false };
  m.mover.mockResolvedValue(undefined);
  m.salvar.mockResolvedValue("novo");
});

describe("CoordenacaoTab", () => {
  it("carrega, falha e mostra o vazio com a ação", () => {
    m.lista = { ...m.lista, data: undefined, isPending: true };
    const { unmount } = montar();
    expect(screen.queryByText("Nenhum apontamento ainda")).toBeNull();
    unmount();
    m.lista = { data: undefined, isPending: false, isError: true, error: new Error("x") };
    const erro = montar();
    expect(screen.queryByText("Nenhum apontamento ainda")).toBeNull();
    erro.unmount();
    m.lista = { data: [], isPending: false, isError: false, error: null };
    const vazio = montar();
    fireEvent.click(screen.getByRole("button", { name: "Novo apontamento" }));
    expect(screen.getByRole("dialog", { name: "Novo apontamento" })).toBeInTheDocument();
    vazio.unmount();
    montar({ disciplinas: [] });
    expect(screen.getByText(/Cadastre as disciplinas/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Novo apontamento" })).toBeNull();
  });

  it("cria com título e disciplina, e avisa quando não salva", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Novo apontamento" }));
    const dialogo = screen.getByRole("dialog");
    const criar = within(dialogo).getByRole("button", { name: "Criar apontamento" });
    expect(criar).toBeDisabled();
    fireEvent.change(within(dialogo).getByLabelText("Título"), { target: { value: "Shaft cruza a viga" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Estrutural" }));
    fireEvent.click(within(dialogo).getByRole("radio", { name: "Alta" }));
    fireEvent.change(within(dialogo).getByLabelText("Local"), { target: { value: "Térreo" } });
    fireEvent.change(within(dialogo).getByLabelText("Descrição"), { target: { value: "Detalhe" } });
    fireEvent.change(within(dialogo).getByLabelText("Onde está a evidência"), { target: { value: "EST-05" } });
    m.salvar.mockRejectedValueOnce(new Error("x"));
    fireEvent.click(criar);
    await waitFor(() => expect(m.toast.error).toHaveBeenCalled());
    fireEvent.click(criar);
    await waitFor(() => expect(m.toast.success).toHaveBeenCalledWith("Apontamento criado"));
    expect(m.salvar).toHaveBeenLastCalledWith({
      id: undefined,
      dados: expect.objectContaining({
        titulo: "Shaft cruza a viga",
        disciplinas: ["d1"],
        prioridade: "alta",
        local: "Térreo",
        evidencia: "EST-05",
      }),
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("filtra por recorte e busca, limpa e troca para o quadro", async () => {
    m.lista.data = [ap(1, "Crítico", { prioridade: "critica" }), ap(2, "Comum", { situacao: "em_correcao" })];
    montar();
    fireEvent.click(screen.getByRole("button", { name: /^Críticos/ }));
    expect(screen.queryByText("Comum")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Críticos/ }));
    expect(screen.getByText("Comum")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Buscar apontamento"), { target: { value: "zzz" } });
    expect(screen.getByText("Nenhum apontamento com esses filtros.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Limpar/ }));
    await userEvent.click(screen.getByRole("button", { name: "Quadro" }));
    const coluna = screen.getByRole("region", { name: "Em correção" });
    fireEvent.click(within(coluna).getByText("Comum"));
    expect(screen.getByRole("dialog", { name: "Comum" })).toBeInTheDocument();
  });

  it("avisa os vencidos e diz quando não há a quem avisar", async () => {
    m.lista.data = [
      ap(1, "Velho", { prazo: "2020-01-01", responsavel_id: "pe1" }),
      ap(2, "Outro", { prazo: "2020-01-01" }),
    ];
    montar();
    expect(screen.getByText("AP-001 (Beatriz Rocha) · AP-002 (A definir)")).toBeInTheDocument();
    const botao = screen.getByRole("button", { name: "Avisar responsáveis" });
    m.cobrar.mockResolvedValueOnce(1);
    fireEvent.click(botao);
    await waitFor(() => expect(m.toast.success).toHaveBeenCalledWith("1 responsável avisado na Pilar"));
    m.cobrar.mockResolvedValueOnce(2);
    fireEvent.click(botao);
    await waitFor(() => expect(m.toast.success).toHaveBeenCalledWith("2 avisos enviados na Pilar"));
    m.cobrar.mockResolvedValueOnce(0);
    fireEvent.click(botao);
    await waitFor(() => expect(m.toast).toHaveBeenCalled());
    m.cobrar.mockRejectedValueOnce(new Error("x"));
    fireEvent.click(botao);
    await waitFor(() => expect(m.toast.error).toHaveBeenCalled());
  });

  it("responde a parte de uma disciplina e mostra o histórico", async () => {
    m.lista.data = [
      ap(5, "Shaft", {
        situacao: "em_correcao",
        descricao: "Fora da faixa",
        local: "2º pavimento",
        evidencia: "EST-05",
        prazo: "2020-01-01",
        responsavel_id: "sumiu",
        apontamento_disciplinas: [
          { disciplina_id: "d1", respondida_em: null },
          { disciplina_id: "d2", respondida_em: "2026-12-20" },
        ],
      }),
    ];
    m.eventos.data = [
      {
        id: "e1",
        acao: "responder",
        detalhe: "Hidráulico",
        comentario: "Desviei",
        autor_nome: "Beatriz",
        criado_em: "2026-12-20T14:00:00Z",
      },
      { id: "e2", acao: "criou", detalhe: null, comentario: null, autor_nome: null, criado_em: "2026-12-19T14:00:00Z" },
    ];
    montar();
    abrir("Shaft");
    expect(screen.getByText("Beatriz respondeu por Hidráulico")).toBeInTheDocument();
    expect(screen.getByText("Alguém da equipe criou o apontamento")).toBeInTheDocument();
    expect(screen.getByText("Respondida")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Marcar como respondida" }));
    await waitFor(() =>
      expect(m.mover).toHaveBeenCalledWith({ id: "a5", acao: "responder", comentario: "", disciplina: "d1" })
    );
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    expect(screen.getByRole("dialog", { name: "Editar AP-005" })).toBeInTheDocument();
  });

  it("devolver pede motivo", async () => {
    m.lista.data = [ap(3, "Pilar", { situacao: "aguardando_validacao" })];
    m.eventos = { data: undefined, isPending: false, isError: true };
    montar();
    abrir("Pilar");
    expect(screen.getByText("Não foi possível carregar o histórico.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Devolver" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Escreva o motivo");
    expect(m.mover).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Comentário interno"), { target: { value: "Falta o corte" } });
    m.mover.mockRejectedValueOnce(new Error("x"));
    fireEvent.click(screen.getByRole("button", { name: "Devolver" }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Devolver" }));
    await waitFor(() => expect(screen.getByLabelText("Comentário interno")).toHaveValue(""));
  });

  it("quem não coordena não valida nem reabre; quem só lê não age", () => {
    m.role = "user";
    m.lista.data = [ap(3, "Pilar", { situacao: "aguardando_validacao" }), ap(1, "Forro", { situacao: "resolvido" })];
    m.eventos = { data: undefined, isPending: true, isError: false };
    const { unmount } = montar();
    abrir("Pilar");
    expect(screen.getByText("Só a coordenação valida e resolve.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Validar e resolver" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    abrir("Forro");
    expect(screen.getByText("Só a coordenação reabre.")).toBeInTheDocument();
    expect(screen.getByText("Validada")).toBeInTheDocument();
    unmount();
    montar({ canEdit: false });
    expect(screen.queryByRole("button", { name: "Novo apontamento" })).toBeNull();
    abrir("Forro");
    expect(screen.queryByLabelText("Comentário interno")).toBeNull();
  });

  it("pedido do cliente leva ao escopo", () => {
    m.lista.data = [ap(6, "Vão novo", { categoria: "pedido_cliente" })];
    montar();
    abrir("Vão novo");
    fireEvent.click(screen.getByRole("button", { name: "Abrir escopo" }));
    expect(onAbrirEscopo).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("começa por uma ata e volta para o apontamento criado", async () => {
    const vazio = montar();
    fireEvent.click(screen.getByRole("button", { name: "Começar por uma ata" }));
    expect(screen.getByText("atas do projeto")).toBeInTheDocument();
    vazio.unmount();
    m.lista.data = [ap(1, "Da ata")];
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Atas" }));
    fireEvent.click(screen.getByText("atas do projeto"));
    expect(screen.getByRole("dialog", { name: "Da ata" })).toBeInTheDocument();
  });

  it("mostra a prancha ligada ao apontamento e avisa que já foi substituída", () => {
    m.lista.data = [ap(1, "Com prancha", { documento_versao_id: "dv1" })];
    montar();
    fireEvent.click(screen.getByText("Com prancha"));
    expect(screen.getByRole("link", { name: "EST-05 R03" })).toHaveAttribute("href", "https://x.y");
    expect(screen.getByText(/já substituída/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    expect(screen.getByLabelText("Documento")).toHaveTextContent("EST-05 R03");
  });

  it("ordena pelas colunas e filtra por disciplina e responsável", async () => {
    m.lista.data = [
      ap(1, "Primeiro", { prazo: "2027-02-01", responsavel_id: "pe1" }),
      ap(2, "Segundo", { prioridade: "critica", prazo: "2027-01-01" }),
    ];
    montar();
    const titulos = () => screen.getAllByText(/^(Primeiro|Segundo)$/).map((e) => e.textContent);
    for (const coluna of ["Prazo", "Prioridade", "Apontamento"]) {
      await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${coluna}`) }));
      expect(titulos()).toHaveLength(2);
    }
    await userEvent.click(screen.getByRole("button", { name: "Responsável" }));
    await userEvent.click(screen.getByRole("option", { name: "A definir" }));
    expect(titulos()).toEqual(["Segundo"]);
    await userEvent.click(screen.getByRole("button", { name: "Disciplina" }));
    await userEvent.click(screen.getByRole("option", { name: "Hidráulico" }));
    expect(screen.queryByText("Segundo")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Novo apontamento" }));
    expect(screen.getByRole("dialog", { name: "Novo apontamento" })).toBeInTheDocument();
  });

  it("comenta sem mudar a situação e cancela com motivo", async () => {
    m.lista.data = [ap(1, "Aberto")];
    montar();
    fireEvent.click(screen.getByText("Aberto", { selector: "p" }));
    const painel = within(screen.getByRole("dialog"));
    fireEvent.change(painel.getByRole("textbox"), { target: { value: "Ciente" } });
    fireEvent.click(painel.getByRole("button", { name: "Só comentar" }));
    await waitFor(() => expect(m.mover).toHaveBeenCalledWith(expect.objectContaining({ acao: "comentar" })));
    await waitFor(() => expect(painel.getByRole("textbox")).toHaveValue(""));
    fireEvent.change(painel.getByRole("textbox"), { target: { value: "Duplicado" } });
    fireEvent.click(painel.getByRole("button", { name: "Cancelar apontamento" }));
    await waitFor(() => expect(m.mover).toHaveBeenLastCalledWith(expect.objectContaining({ acao: "cancelar" })));
  });

  it("escolhe responsável, categoria e documento no formulário", async () => {
    m.lista.data = [ap(1, "Editar isto")];
    montar();
    fireEvent.click(screen.getByText("Editar isto"));
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    for (const [campo, opcao] of [
      ["Responsável", "Beatriz Rocha"],
      ["Categoria", "Definição"],
      ["Documento", "EST-05 R03"],
    ]) {
      await userEvent.click(screen.getByRole("combobox", { name: campo }));
      await userEvent.click(screen.getByRole("option", { name: opcao }));
    }
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(m.salvar).toHaveBeenCalledWith({
        id: "a1",
        dados: expect.objectContaining({ categoria: "definicao", documento_versao_id: "dv1" }),
      })
    );
    expect(m.salvar.mock.calls[0][0].dados.responsavel_id).toBe("pe1");
  });
});
