import { useMemo } from "react";
import { type DropResult } from "@hello-pangea/dnd";
import { PROJECT_PRIORITY_CONFIG, type ProjectPriority } from "@/constants";
import { type Projeto } from "@/types/projetos";
import { type KanbanSort, type KanbanSortAccessors } from "@/lib/kanbanSort";
import { useOrdemQuadro } from "@/hooks/useOrdemQuadro";
import { type ProjetoEtapa } from "@/pages/projetos/hooks/useProjetoEtapas";

const ACESSORES: KanbanSortAccessors<Projeto> = {
  priority: (p) => PROJECT_PRIORITY_CONFIG[p.prioridade as ProjectPriority]?.sortWeight ?? 1,
  dueDate: (p) => p.data_previsao,
  value: (p) => p.valor_contrato,
  name: (p) => p.nome,
};
/** Projeto que ninguém arrastou entra com a prioridade alta primeiro. */
const SORT_DA_ORDEM: KanbanSort = { key: "priority", dir: "asc" };
const idDoProjeto = (p: Projeto) => p.id;

type Opcoes = {
  projetos: Projeto[];
  filtrados: Projeto[];
  etapas: ProjetoEtapa[];
  sort: KanbanSort;
  setSort: (sort: KanbanSort) => void;
  canEdit: boolean;
  moverParaEtapa: (projetoId: string, etapaId: string) => Promise<void>;
  onDragEnd: (result: DropResult) => Promise<void>;
};

/**
 * Colunas do quadro de projetos, no computador e no celular: agrupa por etapa, ordena e
 * guarda onde o card foi solto. A troca de coluna segue o useProjetoStatusMove, com as
 * confirmações de pausar, retomar e reabrir.
 */
export function useQuadroProjetos(opcoes: Opcoes) {
  const { projetos, filtrados, etapas, sort, setSort, canEdit, moverParaEtapa, onDragEnd } = opcoes;
  const { ordenar, soltar } = useOrdemQuadro<Projeto>({
    quadro: "projetos",
    sort,
    setSort,
    padrao: SORT_DA_ORDEM,
    acessores: ACESSORES,
    idDe: idDoProjeto,
  });

  // Agrupa uma vez por render. Projeto sem etapa correspondente cai em `orfaos`
  // (status legado sem coluna) para não sumir da vista.
  const etapaIds = useMemo(() => new Set(etapas.map((e) => e.id)), [etapas]);
  const { porEtapa, orfaos } = useMemo(() => {
    const grupos: Record<string, Projeto[]> = {};
    const semColuna: Projeto[] = [];
    for (const p of filtrados) {
      if (p.etapa_id && etapaIds.has(p.etapa_id)) (grupos[p.etapa_id] ||= []).push(p);
      else semColuna.push(p);
    }
    for (const key of Object.keys(grupos)) grupos[key] = ordenar(key, grupos[key]);
    return { porEtapa: grupos, orfaos: ordenar("sem-coluna", semColuna) };
  }, [filtrados, ordenar, etapaIds]);

  const getProjetosByEtapa = (etapaId: string) => porEtapa[etapaId] || [];

  const guardarLugar = (projetoId: string, etapaId: string, antesDe: string | null) => {
    if (!canEdit || !etapaIds.has(etapaId)) return;
    const daColuna = projetos.filter((p) => p.etapa_id === etapaId);
    soltar(etapaId, projetoId, antesDe, daColuna);
  };

  const soltarNoCelular = (projetoId: string, etapaId: string, antesDe: string | null) => {
    guardarLugar(projetoId, etapaId, antesDe);
    void moverParaEtapa(projetoId, etapaId);
  };

  const aoSoltarNoQuadro = (result: DropResult) => {
    const { source, destination, draggableId } = result;
    if (!destination) return;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;
    const outros = getProjetosByEtapa(destination.droppableId)
      .map(idDoProjeto)
      .filter((id) => id !== draggableId);
    guardarLugar(draggableId, destination.droppableId, outros[destination.index] ?? null);
    void onDragEnd(result);
  };

  /** "Mover para o topo/fim" do menu do card: mesma gravação do arraste. */
  const irPara = (projetoId: string, etapaId: string, onde: "topo" | "fim") => {
    const primeiro = getProjetosByEtapa(etapaId).find((p) => idDoProjeto(p) !== projetoId);
    guardarLugar(projetoId, etapaId, onde === "topo" && primeiro ? idDoProjeto(primeiro) : null);
  };

  return { getProjetosByEtapa, orfaos, aoSoltarNoQuadro, soltarNoCelular, irPara };
}
