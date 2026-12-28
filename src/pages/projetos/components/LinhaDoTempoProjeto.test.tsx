import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ProjetoTimelineEvento } from "../hooks/useProjetoTimeline";

type Comentario = { id: string; texto: string; autor: string; data: string; mencionados?: string[] };
const estado = vi.hoisted(() => ({
  comentarios: [] as Comentario[],
  mutate: vi.fn(),
  mutateAsync: vi.fn(),
  historico: {} as Record<string, unknown>,
  filtros: vi.fn(),
  pode: true,
}));
const notificarMencao = vi.hoisted(() => vi.fn());
const apagarNotificacoesComentario = vi.hoisted(() => vi.fn());

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("../hooks/useProjetoTimeline", () => ({
  useProjetoTimeline: (_id: string, filtros: unknown, ligado: boolean) => {
    estado.filtros(filtros, ligado);
    return estado.historico;
  },
}));
vi.mock("../hooks/useProjetoAtividades", () => ({
  useProjetoAtividades: () => ({
    comentarios: estado.comentarios,
    salvar: { mutate: estado.mutate, mutateAsync: estado.mutateAsync },
  }),
}));
vi.mock("@/hooks/useAditivosProjeto", () => ({ useOrigensAditivos: () => ({ data: undefined }) }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ can: () => estado.pode }) }));
vi.mock("@/hooks/useComentarioAutoria", () => ({
  useComentarioAutoria: () => ({ autorId: "u-eu", podeExcluir: (c: Comentario) => c.autor === "Eu" }),
}));
vi.mock("@/lib/notificarMencao", () => ({ notificarMencao, apagarNotificacoesComentario }));
vi.mock("@/components/atividades/AtividadeComposerComMencoes", () => ({
  AtividadeComposer: ({ onSubmit }: { onSubmit: (t: string, m: string[]) => void }) => (
    <>
      <button onClick={() => onSubmit("Olá @Ana", ["p1"])}>enviar-com-mencao</button>
      <button onClick={() => onSubmit("Sem menção", [])}>enviar-sem-mencao</button>
    </>
  ),
}));
vi.mock("@/components/atividades/ComentarioCard", () => ({
  ComentarioCard: ({
    comentario,
    destacado,
    onExcluir,
  }: {
    comentario: Comentario;
    destacado?: boolean;
    onExcluir?: () => void;
  }) => (
    <div>
      <p data-destacado={String(!!destacado)}>{comentario.texto}</p>
      {onExcluir && <button onClick={onExcluir}>apagar-{comentario.id}</button>}
    </div>
  ),
}));
vi.mock("@/components/portal/EntregaFormDialog", () => ({
  EntregaFormDialog: ({ onCreated }: { onCreated: () => void }) => <button onClick={onCreated}>criar-entrega</button>,
}));

import { LinhaDoTempoProjeto } from "./LinhaDoTempoProjeto";

const evento = (p: Partial<ProjetoTimelineEvento>): ProjetoTimelineEvento => ({
  chave: `e-${p.tipo}`,
  disciplinaId: null,
  disciplinaNome: null,
  tipo: "projeto_iniciado",
  ocorridoEm: "2026-05-01T10:00:00Z",
  detalhe: null,
  autorNome: null,
  ...p,
});

const qc = new QueryClient();
const montar = (props: Partial<React.ComponentProps<typeof LinhaDoTempoProjeto>> = {}) =>
  render(
    <QueryClientProvider client={qc}>
      <LinhaDoTempoProjeto
        projetoId="p1"
        pessoas={[{ id: "p1", nome: "Ana" }]}
        disciplinas={[{ id: "d1", nome: "Estrutural" }]}
        autorNome="Eu"
        canEdit
        podeCriarAditivo={false}
        abrirAditivos={vi.fn()}
        {...props}
      />
    </QueryClientProvider>
  );

beforeEach(() => {
  vi.clearAllMocks();
  estado.comentarios = [];
  estado.pode = true;
  estado.historico = { data: [], isLoading: false, isError: false, hasNextPage: false };
});

describe("LinhaDoTempoProjeto", () => {
  it("carregando mostra a forma da lista; vazio explica o que aparece ali", () => {
    estado.historico = { data: undefined, isLoading: true };
    const { unmount } = montar();
    expect(screen.getByRole("status")).toHaveTextContent("Carregando a atividade");
    unmount();
    estado.historico = { data: [] };
    montar();
    expect(screen.getByText("Nada aconteceu por aqui ainda")).toBeInTheDocument();
  });

  it("mistura comentário e registro na mesma lista, do mais novo para o mais antigo", () => {
    estado.comentarios = [{ id: "c1", texto: "Conferir a cota", autor: "Ana", data: "2026-05-02T10:00:00Z" }];
    estado.historico.data = [
      evento({
        tipo: "portal_entrega_aprovada",
        ocorridoEm: "2026-05-03T10:00:00Z",
        disciplinaNome: "Estrutural",
        detalhe: "Prancha 3",
        autorNome: "Helena",
      }),
      evento({ tipo: "projeto_iniciado" }),
    ];
    montar();
    const itens = within(screen.getByRole("list", { name: "Atividade do projeto" })).getAllByRole("listitem");
    expect(itens.map((i) => i.textContent)).toEqual([
      expect.stringMatching(/Entrega aprovada pelo cliente.*Prancha 3.*Helena · Estrutural/),
      "Conferir a cota",
      expect.stringContaining("Projeto iniciado"),
    ]);
  });

  it("o recorte pede só aqueles registros e deixa os comentários de fora", () => {
    estado.comentarios = [{ id: "c1", texto: "Conferir a cota", autor: "Ana", data: "2026-05-02T10:00:00Z" }];
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Revisões" }));
    expect(estado.filtros).toHaveBeenLastCalledWith(
      expect.objectContaining({ tipos: ["revisao_registrada", "revisao_concluida"] }),
      true
    );
    expect(screen.queryByText("Conferir a cota")).not.toBeInTheDocument();
    expect(screen.getByText("Nada neste recorte")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Comentários" }));
    expect(screen.getByText("Conferir a cota")).toBeInTheDocument();
    expect(estado.filtros).toHaveBeenLastCalledWith(expect.anything(), false);
  });

  it("o link de um aviso abre nos comentários, com o comentário destacado", () => {
    estado.comentarios = [
      { id: "c1", texto: "primeiro", autor: "A", data: "2026-01-01" },
      { id: "c2", texto: "segundo", autor: "B", data: "2026-01-02" },
    ];
    montar({ comentarioDestacado: "c2" });
    expect(screen.getByRole("button", { name: "Comentários" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("primeiro")).toHaveAttribute("data-destacado", "false");
    expect(screen.getByText("segundo")).toHaveAttribute("data-destacado", "true");
  });

  it("comenta com menção e avisa a pessoa só depois de salvar", () => {
    estado.comentarios = [{ id: "c1", texto: "antigo", autor: "A", data: "2026-01-01" }];
    montar();
    fireEvent.click(screen.getByText("enviar-com-mencao"));
    const [payload, opts] = estado.mutate.mock.calls[0];
    expect(payload.comentarios).toHaveLength(2);
    const novo = payload.comentarios[1];
    expect(novo).toMatchObject({ texto: "Olá @Ana", autor: "Eu", autorId: "u-eu", mencionados: ["p1"] });
    expect(notificarMencao).not.toHaveBeenCalled();
    opts.onSuccess();
    expect(notificarMencao).toHaveBeenCalledWith("projeto", "p1", ["p1"], "Olá @Ana", novo.id);

    fireEvent.click(screen.getByText("enviar-sem-mencao"));
    expect(estado.mutate.mock.calls[1][0].comentarios[1].mencionados).toBeUndefined();
  });

  it("só oferece apagar o que a pessoa pode apagar, e limpa o aviso dele", async () => {
    estado.comentarios = [
      { id: "c1", texto: "meu", autor: "Eu", data: "2026-01-01" },
      { id: "c2", texto: "do outro", autor: "B", data: "2026-01-02" },
    ];
    montar();
    expect(screen.queryByText("apagar-c2")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("apagar-c1"));
    expect(estado.mutateAsync).toHaveBeenCalledWith({ comentarios: [estado.comentarios[1]] });
    await waitFor(() => expect(apagarNotificacoesComentario).toHaveBeenCalledWith("projeto", "p1", "c1"));
  });

  it("solicitar ao cliente atualiza a linha do tempo quando a entrega nasce", () => {
    const invalidar = vi.spyOn(qc, "invalidateQueries");
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Solicitar ao cliente" }));
    fireEvent.click(screen.getByText("criar-entrega"));
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ["projeto-timeline", "p1"] });
  });

  it("sem permissão some o que grava", () => {
    estado.pode = false;
    montar({ canEdit: false });
    expect(screen.queryByRole("button", { name: /Registrar|Solicitar/ })).not.toBeInTheDocument();
  });
});
