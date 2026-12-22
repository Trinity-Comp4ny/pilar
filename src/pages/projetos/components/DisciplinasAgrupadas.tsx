import { Link, useNavigate } from "react-router-dom";
import { FolderOpen } from "lucide-react";
import { useAcoesDeConfirmacao } from "@/pages/projetos/components/useAcoesDeConfirmacao";
import { EvidenciaArquivo, UltimaConfirmacao } from "@/pages/projetos/components/EvidenciaDisciplina";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { RowActions } from "@/components/data/RowActions";
import { useIsMobile } from "@/hooks/use-mobile";
import type { Evidencia } from "@/hooks/useConfirmacoes";
import { cn } from "@/lib/utils";
import { DisciplinaStatusBadge } from "@/pages/projetos/components/DisciplinaStatusBadge";
import {
  estaConcluida,
  type AgrupamentoDisciplina,
  type GrupoDisciplinas,
  type LinhaDisciplina,
} from "@/pages/projetos/lib/agruparDisciplinas";
import { formatDateShort, getDiscDeadlineStatus, getResponsaveisList } from "@/types/projetos";

function Prazo({ disciplina }: LinhaDisciplina) {
  const prazo = getDiscDeadlineStatus(disciplina);
  if (!disciplina.data_previsao) return <span className="text-muted-foreground">—</span>;
  return (
    <span
      className={cn(
        "whitespace-nowrap tabular-nums",
        prazo?.status_data === "em_atraso" && "font-medium text-danger-strong",
        prazo?.status_data === "atencao" && "font-medium text-warning-strong"
      )}
    >
      {formatDateShort(disciplina.data_previsao)}
      {prazo?.status_data === "em_atraso" && prazo.days > 0 && ` · ${prazo.days}d`}
    </span>
  );
}

interface Props {
  grupos: GrupoDisciplinas[];
  por: AgrupamentoDisciplina;
  evidencias: Map<string, Evidencia> | undefined;
  canEdit: boolean;
}

/**
 * Disciplinas em grupos (por responsável, projeto ou prazo), com a evidência da pasta ligada e quem
 * confirmou por último (SPEC 177). Nada aqui conclui disciplina: a mudança vem de uma pessoa.
 */
export function DisciplinasAgrupadas({ grupos, por, evidencias, canEdit }: Props) {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const confirmacao = useAcoesDeConfirmacao();

  const ev = (l: LinhaDisciplina) => (l.disciplina.id ? evidencias?.get(l.disciplina.id) : undefined);

  const colunas: ColumnDef<LinhaDisciplina>[] = [
    {
      key: "disciplina",
      header: "Disciplina",
      className: "w-[20%]",
      mobile: "title",
      cell: (l) => <span className="font-medium text-foreground">{l.disciplina.disciplina}</span>,
    },
    ...(por === "projeto"
      ? [
          {
            key: "responsavel",
            header: "Responsável",
            className: "w-[18%] text-ink-soft",
            mobile: "subtitle" as const,
            cell: (l: LinhaDisciplina) =>
              getResponsaveisList(l.disciplina)
                .map((r) => r.responsavel_nome)
                .filter(Boolean)
                .join(", ") || "—",
          },
        ]
      : [
          {
            key: "projeto",
            header: "Projeto",
            className: "w-[22%]",
            mobile: "subtitle" as const,
            cell: (l: LinhaDisciplina) => (
              <Link
                to={`/projetos/${l.projeto.id}#disciplinas`}
                className="text-ink-soft underline-offset-4 hover:text-foreground hover:underline"
              >
                {l.projeto.nome}
              </Link>
            ),
          },
        ]),
    { key: "prazo", header: "Prazo", className: "w-[110px]", cell: (l) => <Prazo {...l} /> },
    {
      key: "status",
      header: "Status",
      className: "w-[150px]",
      mobile: "badge",
      cell: (l) => (
        <>
          <DisciplinaStatusBadge status={l.disciplina.status} />
          {isMobile && (
            <div className="mt-2 space-y-1 text-xs">
              <p className="text-ink-soft">
                Prazo: <Prazo {...l} />
              </p>
              {!estaConcluida(l.disciplina) && <EvidenciaArquivo e={ev(l)} />}
              <UltimaConfirmacao e={ev(l)} />
            </div>
          )}
        </>
      ),
    },
    {
      key: "evidencia",
      header: "Evidência",
      className: "w-[18%]",
      cell: (l) =>
        estaConcluida(l.disciplina) ? (
          <span className="text-xs text-muted-foreground">—</span>
        ) : (
          <EvidenciaArquivo e={ev(l)} />
        ),
    },
    {
      key: "confirmado",
      header: "Última confirmação",
      className: "w-[18%]",
      cell: (l) => <UltimaConfirmacao e={ev(l)} />,
    },
    {
      key: "acoes",
      header: <span className="sr-only">Ações</span>,
      align: "end",
      className: "w-12",
      mobile: "trailing",
      cell: (l) => {
        const { id } = l.disciplina;
        const aberta = canEdit && !!id && !estaConcluida(l.disciplina);
        return (
          <RowActions
            label={`${l.disciplina.disciplina}, ${l.projeto.nome}`}
            actions={[
              ...(aberta
                ? confirmacao.acoes(
                    { disciplinaId: id, disciplina: l.disciplina.disciplina, projeto: l.projeto.nome },
                    ev(l)
                  )
                : []),
              {
                label: "Abrir arquivos do projeto",
                icon: FolderOpen,
                onClick: () => navigate(`/projetos/${l.projeto.id}#arquivos`),
              },
            ]}
          />
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      {grupos.map((g) => (
        <section key={g.id} aria-label={g.titulo}>
          <h3 className="mb-2 flex items-baseline gap-2 px-1 text-sm font-semibold text-foreground">
            {g.titulo}
            <span className="text-xs font-normal text-muted-foreground">
              {g.linhas.length}
              {g.detalhe && ` · ${g.detalhe}`}
            </span>
          </h3>
          <DataTable
            columns={colunas}
            data={{ rows: g.linhas, isPending: false, error: null }}
            rowKey={(l) => `${g.id}-${l.projeto.id}-${l.disciplina.id ?? l.disciplina.disciplina}`}
            minWidth="960px"
            larguraFixa
          />
        </section>
      ))}
      {confirmacao.dialogo}
    </div>
  );
}
