import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Apontamento } from "@/pages/projetos/lib/apontamentos";
import type { Ata, ItemDaAta } from "@/pages/projetos/hooks/useAtas";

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
  atas: { data: [] as unknown, isPending: false, isError: false },
  salvar: vi.fn(),
  analisar: vi.fn(),
  analisando: false,
  decidir: vi.fn(),
  excluir: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("@/pages/projetos/hooks/useAtas", () => ({
  useAtas: () => m.atas,
  useAtaMutations: () => ({
    salvar: { mutateAsync: m.salvar, isPending: false },
    analisar: { mutateAsync: m.analisar, isPending: m.analisando },
    decidir: { mutateAsync: m.decidir, isPending: false },
    excluir: { mutateAsync: m.excluir, isPending: false },
  }),
}));
vi.mock("@/pages/projetos/hooks/useApontamentos", () => ({
  useApontamentoMutations: () => ({ salvar: { mutateAsync: vi.fn() } }),
}));
vi.mock("@/pages/projetos/hooks/useDocumentos", () => ({ useDocumentos: () => m.documentos }));
vi.mock("sonner", () => ({ toast: m.toast }));

import { AtasDoProjeto } from "./AtasDoProjeto";

const item = (id: string, p: Partial<ItemDaAta> = {}): ItemDaAta => ({
  id,
  ordem: 1,
  tipo: "pendencia",
  titulo: `Item ${id}`,
  trecho: `Trecho ${id}`,
  categoria: "definicao",
  prioridade: "media",
  disciplinas: ["d1"],
  responsavel_id: null,
  prazo: null,
  parecido_id: null,
  situacao: "pendente",
  apontamento_id: null,
  ...p,
});
const ata = (p: Partial<Ata> = {}): Ata => ({
  id: "ata1",
  titulo: "Reunião 1",
  data: "2026-12-15",
  texto: "Texto inteiro da ata",
  analisada_em: "2026-12-15T10:00:00Z",
  projeto_ata_itens: [],
  ...p,
});
const onAbrirApontamento = vi.fn();
const montar = (props: Partial<Parameters<typeof AtasDoProjeto>[0]> = {}) =>
  render(
    <AtasDoProjeto
      projetoId="p"
      hoje="2026-12-22"
      apontamentos={[{ id: "a5", numero: 5, titulo: "Shaft na viga" } as Apontamento]}
      disciplinas={[{ id: "d1", nome: "Estrutural" }]}
      pessoas={[{ id: "pe1", nome: "Beatriz Rocha" }]}
      canEdit
      coordena
      onAbrirApontamento={onAbrirApontamento}
      {...props}
    />
  );
const abrir = () => fireEvent.click(screen.getByRole("button", { name: /Reunião 1/ }));

beforeEach(() => {
  vi.clearAllMocks();
  m.analisando = false;
  m.atas = { data: [], isPending: false, isError: false };
  for (const f of [m.analisar, m.decidir, m.excluir]) f.mockResolvedValue(undefined);
  m.salvar.mockResolvedValue("ata1");
});

describe("AtasDoProjeto", () => {
  it("carrega, falha e diz a situação de cada ata", () => {
    m.atas = { data: undefined, isPending: true, isError: false };
    const a = montar();
    expect(screen.queryByText("Nenhuma ata ainda")).toBeNull();
    a.unmount();
    m.atas = { data: undefined, isPending: false, isError: true };
    const b = montar();
    expect(screen.getByText("Não foi possível carregar as atas.")).toBeInTheDocument();
    b.unmount();
    m.atas = {
      data: [
        ata({ id: "x", titulo: "A", analisada_em: null }),
        ata({ id: "y", titulo: "B", projeto_ata_itens: [item("1"), item("2")] }),
        ata({ id: "z", titulo: "C" }),
      ],
      isPending: false,
      isError: false,
    };
    montar({ canEdit: false });
    for (const t of ["Não analisada", "2 para decidir", "Revisada"]) expect(screen.getByText(t)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Nova ata" })).toBeNull();
  });

  it("salva, analisa e mostra a falha sem criar nada", async () => {
    const { rerender } = montar();
    fireEvent.click(screen.getByRole("button", { name: "Nova ata" }));
    const d = screen.getByRole("dialog");
    fireEvent.change(within(d).getByLabelText("Reunião"), { target: { value: "Reunião 1" } });
    fireEvent.change(within(d).getByLabelText("Texto da ata"), { target: { value: "Texto" } });
    m.salvar.mockRejectedValueOnce(new Error("x"));
    fireEvent.click(within(d).getByRole("button", { name: "Salvar e analisar" }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalled());
    m.analisar.mockRejectedValueOnce(new Error("Não consegui falar com a IA agora."));
    m.atas = { ...m.atas, data: [ata({ analisada_em: null })] };
    fireEvent.click(within(d).getByRole("button", { name: "Salvar e analisar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não consegui falar com a IA agora. Nada foi criado.");
    expect(m.salvar).toHaveBeenLastCalledWith({ titulo: "Reunião 1", data: "2026-12-22", texto: "Texto" });
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(screen.getByText("Esta ata ainda não foi analisada.")).toBeInTheDocument());
    expect(m.analisar).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: "Atas" }));
    expect(screen.getByText("Não analisada")).toBeInTheDocument();
    rerender(<div />);
  });

  it("vincula ao parecido, rejeita e abre o que já virou apontamento", async () => {
    m.atas.data = [
      ata({
        projeto_ata_itens: [
          item("1", { parecido_id: "a5", categoria: "pedido_cliente", prazo: "2026-12-30", responsavel_id: "pe1" }),
          item("2", { ordem: 2, situacao: "criada", apontamento_id: "a5", disciplinas: [], prioridade: null }),
          item("3", { ordem: 3, tipo: "decisao" }),
          item("4", { ordem: 4, tipo: "pergunta" }),
        ],
      }),
    ];
    montar();
    abrir();
    expect(screen.getByText(/Parece o AP-005/)).toBeInTheDocument();
    expect(screen.getByText(/Pedido do cliente/)).toBeInTheDocument();
    expect(screen.getByText("Virou apontamento")).toBeInTheDocument();
    expect(screen.getByText("Decisão")).toBeInTheDocument();
    expect(screen.getByText("Pergunta")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Vincular ao AP-005" }));
    await waitFor(() => expect(m.decidir).toHaveBeenCalledWith({ id: "1", decisao: "vincular", apontamento: "a5" }));
    m.decidir.mockRejectedValueOnce(new Error("x"));
    fireEvent.click(screen.getByRole("button", { name: "Rejeitar" }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Abrir AP-005" }));
    expect(onAbrirApontamento).toHaveBeenCalledWith("a5");
  });

  it("revisa antes de criar, já preenchido com a sugestão", async () => {
    m.atas.data = [ata({ projeto_ata_itens: [item("1", { categoria: null, prioridade: null })] })];
    montar();
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "Revisar e criar" }));
    const d = screen.getByRole("dialog");
    expect(within(d).getByLabelText("Título")).toHaveValue("Item 1");
    m.decidir.mockRejectedValueOnce(new Error("x"));
    fireEvent.click(within(d).getByRole("button", { name: "Criar apontamento" }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalled());
    fireEvent.click(within(d).getByRole("button", { name: "Criar apontamento" }));
    await waitFor(() => expect(m.toast.success).toHaveBeenCalled());
    expect(m.decidir).toHaveBeenLastCalledWith({
      id: "1",
      decisao: "criar",
      dados: expect.objectContaining({
        titulo: "Item 1",
        descricao: "Trecho 1",
        disciplinas: ["d1"],
        evidencia: "Ata: Reunião 1",
      }),
    });
  });

  it("apaga a ata depois de confirmar", async () => {
    m.atas.data = [ata()];
    montar();
    abrir();
    expect(screen.getByText("Nenhum trecho sustenta uma pendência.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Analisar de novo" }));
    expect(m.analisar).toHaveBeenCalledWith("ata1");
    m.excluir.mockRejectedValueOnce(new Error("x"));
    fireEvent.click(screen.getByRole("button", { name: "Apagar ata" }));
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalled());
    fireEvent.click(await screen.findByRole("button", { name: "Apagar ata" }));
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(m.toast.success).toHaveBeenCalledWith("Ata apagada"));
    expect(screen.queryByText("Texto da ata")).toBeNull();
  });

  it("quem não coordena só lê as sugestões; analisando mostra o esqueleto", () => {
    m.atas.data = [ata({ projeto_ata_itens: [item("1")] })];
    const { unmount } = montar({ coordena: false });
    abrir();
    expect(screen.getByText("Só a coordenação cria, vincula ou rejeita.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rejeitar" })).toBeNull();
    unmount();
    m.analisando = true;
    montar();
    abrir();
    expect(screen.queryByText("Item 1")).toBeNull();
  });

  it("com atas na lista, abre e fecha a nova ata", () => {
    m.atas.data = [ata()];
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Nova ata" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
