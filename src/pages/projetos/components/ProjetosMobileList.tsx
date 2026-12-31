import type { ComponentProps } from "react";
import { QuickAddCard } from "@/pages/projetos/components/QuickAddCard";
import { acoesDaEtapa } from "@/pages/projetos/lib/acoesDaEtapa";
import { type Projeto } from "@/types/projetos";
import { KanbanCardToque, KanbanMobile } from "@/components/kanban/KanbanMobile";
import { corDaEtapaProjeto, type ProjetoEtapa } from "@/pages/projetos/hooks/useProjetoEtapas";
import { ProjectCard } from "@/pages/projetos/components/ProjectCard";

interface ProjetosMobileListProps {
  canEdit: boolean;
  rentabilidadeMap: Record<string, number>;
  etapas: ProjetoEtapa[];
  getProjetosByEtapa: (etapaId: string) => Projeto[];
  orfaos: Projeto[];
  onCardClick: (projeto: Projeto) => void;
  onEditClick: (projeto: Projeto) => void;
  onDelete: (id: string) => void;
  onMoveStatus: (projetoId: string, newStatus: string) => void;
  onSoltar: (projetoId: string, etapaId: string, antesDe: string | null) => void;
  onIrPara: (projetoId: string, etapaId: string, onde: "topo" | "fim") => void;
  clientes: { id: string; nome: string }[];
  onQuickAddCreated: () => void;
  onEditarEtapa: (etapa: ProjetoEtapa) => void;
  onReordenarEtapa: (etapaId: string, dir: -1 | 1) => void;
  onExcluirEtapa: (etapa: ProjetoEtapa) => void;
}

// Quadro de projetos no celular: as mesmas colunas (etapas) do computador, lado a lado,
// passando com o dedo (KanbanMobile). Segurar e arrastar o card muda a coluna e a posição;
// o menu dele muda o status.
export function ProjetosMobileList({
  canEdit,
  rentabilidadeMap,
  etapas,
  getProjetosByEtapa,
  orfaos,
  onCardClick,
  onEditClick,
  onDelete,
  onMoveStatus,
  onSoltar,
  onIrPara,
  clientes,
  onQuickAddCreated,
  onEditarEtapa,
  onReordenarEtapa,
  onExcluirEtapa,
}: ProjetosMobileListProps) {
  const card = (projeto: Projeto, etapaId?: string) => (
    <KanbanCardToque
      key={projeto.id}
      id={projeto.id}
      onExtremo={
        canEdit && etapaId && getProjetosByEtapa(etapaId).length > 1
          ? (onde) => onIrPara(projeto.id, etapaId, onde)
          : undefined
      }
    >
      <ProjectCard
        projeto={projeto}
        onClick={onCardClick}
        onEdit={onEditClick}
        onDelete={onDelete}
        onMoveStatus={canEdit ? onMoveStatus : undefined}
        canEdit={canEdit}
        margemBrutaPct={rentabilidadeMap[projeto.id] ?? null}
      />
    </KanbanCardToque>
  );
  const colunas: ComponentProps<typeof KanbanMobile>["colunas"] = etapas.map((etapa, idx) => {
    const items = getProjetosByEtapa(etapa.id);
    return {
      id: etapa.id,
      titulo: etapa.nome,
      cor: corDaEtapaProjeto(etapa.cor),
      quantidade: items.length,
      acoes: canEdit
        ? acoesDaEtapa(etapa, idx, etapas.length, {
            onEditar: onEditarEtapa,
            onReordenar: onReordenarEtapa,
            onExcluir: onExcluirEtapa,
          })
        : undefined,
      rodape: canEdit ? (
        <QuickAddCard etapaId={etapa.id} clientes={clientes} onCreated={onQuickAddCreated} />
      ) : undefined,
      children: items.map((p) => card(p, etapa.id)),
    };
  });
  // Status legado sem coluna: aparece para não sumir, como no computador.
  if (orfaos.length > 0) {
    colunas.push({
      id: "sem-coluna",
      titulo: "Sem coluna",
      cor: "#94a3b8",
      quantidade: orfaos.length,
      children: orfaos.map((p) => card(p)),
    });
  }

  return <KanbanMobile colunas={colunas} ariaLabel="Quadro de projetos" onMover={canEdit ? onSoltar : undefined} />;
}
