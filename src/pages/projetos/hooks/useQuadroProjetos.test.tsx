import { type ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type DropResult } from "@hello-pangea/dnd";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import type { Projeto } from "@/types/projetos";
import type { KanbanSort } from "@/lib/kanbanSort";
import { useQuadroProjetos } from "./useQuadroProjetos";

const banco = vi.hoisted(() => ({
  linhas: [] as { coluna: string; item_id: string; posicao: number }[],
  upsert: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));
vi.mock("@/integrations/supabase/client", () => {
  const consulta = {
    select: () => consulta,
    eq: () => consulta,
    order: () => consulta,
    range: () => Promise.resolve({ data: banco.linhas, error: null }),
    upsert: banco.upsert,
  };
  return { supabase: { from: () => consulta } };
});

const projeto = (id: string, etapa_id: string | null, prioridade = "Média") =>
  ({ id, nome: id, etapa_id, prioridade, data_previsao: null, valor_contrato: 0 }) as unknown as Projeto;

const projetos = [projeto("a", "e-1", "Alta"), projeto("b", "e-1"), projeto("c", "e-2"), projeto("orfao", null)];
const etapas = [
  { id: "e-1", nome: "Um", ordem: 0, cor: null, bucket: "Planejamento" as const },
  { id: "e-2", nome: "Dois", ordem: 1, cor: null, bucket: "Em andamento" as const },
];
const manual: KanbanSort = { key: "manual", dir: "asc" };

function montar({ canEdit = true, sort = manual }: { canEdit?: boolean; sort?: KanbanSort } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const h = {
    setSort: vi.fn(),
    moverParaEtapa: vi.fn().mockResolvedValue(undefined),
    onDragEnd: vi.fn().mockResolvedValue(undefined),
  };
  const { result } = renderHook(
    () => useQuadroProjetos({ projetos, filtrados: projetos, etapas, sort, canEdit, ...h }),
    { wrapper }
  );
  return { quadro: result, ...h };
}

const ids = (lista: Projeto[]) => lista.map((p) => p.id);
const drop = (id: string, de: string, indiceDe: number, para: string | null, indicePara = 0) =>
  ({
    draggableId: id,
    source: { droppableId: de, index: indiceDe },
    destination: para ? { droppableId: para, index: indicePara } : null,
  }) as DropResult;

describe("useQuadroProjetos", () => {
  beforeEach(() => {
    banco.linhas = [];
    banco.upsert.mockReset().mockResolvedValue({ error: null });
    vi.mocked(toast.error).mockClear();
  });

  it("agrupa por etapa, separa os órfãos e respeita a posição gravada", async () => {
    banco.linhas = [{ coluna: "e-1", item_id: "b", posicao: 1 }];
    const { quadro } = montar();
    await waitFor(() => expect(ids(quadro.current.getProjetosByEtapa("e-1"))).toEqual(["b", "a"]));
    expect(ids(quadro.current.orfaos)).toEqual(["orfao"]);
    expect(quadro.current.getProjetosByEtapa("nada")).toEqual([]);
  });

  it("soltar no quadro guarda o lugar e segue o movimento de sempre", async () => {
    const { quadro, onDragEnd } = montar();
    const resultado = drop("c", "e-2", 0, "e-1", 1);
    await act(async () => quadro.current.aoSoltarNoQuadro(resultado));
    expect(onDragEnd).toHaveBeenCalledWith(resultado);
    expect(banco.upsert.mock.calls[0][0]).toContainEqual({
      quadro: "projetos",
      coluna: "e-1",
      item_id: "c",
      posicao: 2000,
    });
    await waitFor(() => expect(ids(quadro.current.getProjetosByEtapa("e-1"))).toEqual(["a", "b"]));
  });

  it("soltar fora ou no mesmo lugar não faz nada", async () => {
    const { quadro, onDragEnd } = montar();
    await act(async () => quadro.current.aoSoltarNoQuadro(drop("a", "e-1", 0, null)));
    await act(async () => quadro.current.aoSoltarNoQuadro(drop("a", "e-1", 0, "e-1", 0)));
    expect(onDragEnd).not.toHaveBeenCalled();
    expect(banco.upsert).not.toHaveBeenCalled();
  });

  it("no celular, com outra ordenação, volta para a ordem do quadro; falha ao gravar avisa", async () => {
    banco.upsert.mockResolvedValue({ error: new Error("RLS") });
    const { quadro, setSort, moverParaEtapa } = montar({ sort: { key: "name", dir: "asc" } });
    await act(async () => quadro.current.soltarNoCelular("b", "e-1", "a"));
    expect(setSort).toHaveBeenCalledWith(manual);
    expect(moverParaEtapa).toHaveBeenCalledWith("b", "e-1");
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
  });

  it("sem permissão ou em coluna que não é etapa não grava", async () => {
    const semPermissao = montar({ canEdit: false });
    await act(async () => semPermissao.quadro.current.soltarNoCelular("a", "e-2", null));
    const { quadro } = montar();
    await act(async () => quadro.current.soltarNoCelular("a", "sem-coluna", null));
    expect(banco.upsert).not.toHaveBeenCalled();
  });

  it("mover para o topo ou o fim grava a posição dentro da coluna", async () => {
    const { quadro, moverParaEtapa } = montar();
    await act(async () => quadro.current.irPara("b", "e-1", "topo"));
    await waitFor(() => expect(ids(quadro.current.getProjetosByEtapa("e-1"))).toEqual(["b", "a"]));
    await act(async () => quadro.current.irPara("b", "e-1", "fim"));
    await waitFor(() => expect(ids(quadro.current.getProjetosByEtapa("e-1"))).toEqual(["a", "b"]));
    expect(moverParaEtapa).not.toHaveBeenCalled();
  });
});
