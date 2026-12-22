import { useMemo } from "react";
import { parseISO } from "date-fns";
import { ExternalLink, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { AvatarStack } from "@/components/AvatarStack";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { PROJECT_PRIORITY, PROJECT_PRIORITY_CONFIG } from "@/constants";
import { useIsMobile } from "@/hooks/use-mobile";
import { useEvidencias } from "@/hooks/useConfirmacoes";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { usePermissions } from "@/hooks/usePermissions";
import { PontoStatus } from "@/components/StatusBadge";
import { haQuanto, resumoArquivos } from "@/lib/confirmacao";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EtapaSelect } from "@/pages/projetos/components/EtapaSelect";
import { type ProjetoEtapa } from "@/pages/projetos/hooks/useProjetoEtapas";
import {
  disciplinaAtual,
  resumirEvidencias,
  semFonteVinculada,
  situacaoDoProjeto,
  type ResumoEvidencia,
} from "@/pages/projetos/lib/situacaoProjeto";
import { getDeadlineStatus, getProjectProgress, getResponsaveisList, type Projeto } from "@/types/projetos";

interface ListaProjetosProps {
  projetos: Projeto[];
  etapas: ProjetoEtapa[];
  canEdit: boolean;
  /** Margem bruta por projeto (%). Vazio para quem não vê o financeiro. */
  margens?: Record<string, number>;
  onCardClick: (projeto: Projeto) => void;
  onEditClick: (projeto: Projeto) => void;
  onDelete: (id: string) => void;
  onMoverEtapa: (projetoId: string, etapaId: string) => void;
}

const prazoCurto = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" });
const prazoOutroAno = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
const prazoPorExtenso = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" });

function PrazoProjeto({ projeto }: { projeto: Projeto }) {
  const previsao = projeto.data_previsao;
  if (!previsao) return <span className="text-muted-foreground">—</span>;

  const data = parseISO(previsao);
  if (Number.isNaN(data.getTime())) return <span className="text-muted-foreground">—</span>;

  const prazo = getDeadlineStatus(projeto);
  const formato = data.getFullYear() === new Date().getFullYear() ? prazoCurto : prazoOutroAno;
  return (
    <time
      dateTime={previsao}
      title={[prazoPorExtenso.format(data), prazo?.label].filter(Boolean).join(" · ")}
      className={cn(
        "whitespace-nowrap",
        prazo?.status_data === "em_atraso" && "font-medium text-destructive",
        prazo?.status_data === "atencao" && "font-medium text-warning-strong"
      )}
    >
      {formato.format(data)}
    </time>
  );
}

/** Cliente e, só quando pede atenção, a prioridade: média e baixa não disputam a linha. */
function LinhaDeApoio({ projeto }: { projeto: Projeto }) {
  const prioridade = projeto.prioridade && PROJECT_PRIORITY_CONFIG[projeto.prioridade];
  const destaca = projeto.prioridade === PROJECT_PRIORITY.ALTA;
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs font-normal text-muted-foreground">
      <span className="truncate">{projeto.cliente_nome || "Sem cliente"}</span>
      {prioridade && destaca && (
        <span className="inline-flex shrink-0 items-center gap-1 text-ink-soft">
          <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", prioridade.dotColor)} />
          {prioridade.label}
        </span>
      )}
    </span>
  );
}

/** A disciplina que puxa o projeto agora e quanto das disciplinas já foi concluído. */
function AndamentoProjeto({ projeto }: { projeto: Projeto }) {
  const progresso = getProjectProgress(projeto.disciplinas);
  const atual = disciplinaAtual(projeto.disciplinas);
  return (
    <div className="w-32 max-w-full">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="truncate text-ink-soft">
          {atual?.disciplina ?? (projeto.disciplinas?.length ? "Tudo concluído" : "Sem disciplinas")}
        </span>
        <span className="tabular-nums text-muted-foreground" aria-hidden>
          {progresso}%
        </span>
      </div>
      <Progress aria-label={`Progresso de ${projeto.nome}`} value={progresso} className="mt-1.5 h-1" />
    </div>
  );
}

function SituacaoProjeto({
  projeto,
  resumo,
  usaFontes,
}: {
  projeto: Projeto;
  resumo: ResumoEvidencia | undefined;
  usaFontes: boolean;
}) {
  const { tom, texto } = situacaoDoProjeto(projeto, resumo);
  return (
    <div className="min-w-0">
      <PontoStatus tom={tom}>{texto}</PontoStatus>
      {resumo?.arquivo && (
        <p className="max-w-44 truncate pl-4 text-xs text-muted-foreground">
          {resumoArquivos(resumo.arquivo.arquivos_novos, resumo.arquivo.arquivos_alterados)},{" "}
          {haQuanto(resumo.arquivo.arquivo_em)}
        </p>
      )}
      {usaFontes && semFonteVinculada(resumo) && (
        <p className="pl-4 text-xs text-muted-foreground" title="Sem pasta ligada, a Pilar não sabe se houve entrega.">
          Sem fonte vinculada
        </p>
      )}
    </div>
  );
}

function ResponsaveisProjeto({ projeto }: { projeto: Projeto }) {
  const nomes = (projeto.disciplinas ?? [])
    .flatMap((disciplina) => getResponsaveisList(disciplina))
    .map((responsavel) => responsavel.responsavel_nome?.trim())
    .filter(Boolean);

  return nomes.length > 0 ? (
    <div role="group" aria-label={`Responsáveis de ${projeto.nome}: ${[...new Set(nomes)].join(", ")}`}>
      <AvatarStack pessoas={nomes} max={3} />
    </div>
  ) : (
    <span className="text-muted-foreground" aria-label="Sem responsáveis">
      —
    </span>
  );
}

export function ListaProjetos({
  projetos,
  etapas,
  canEdit,
  margens = {},
  onCardClick,
  onEditClick,
  onDelete,
  onMoverEtapa,
}: ListaProjetosProps) {
  const isMobile = useIsMobile();

  const { can } = usePermissions();
  const podeVerValor = can("financeiro");
  const dinheiro = useMoneyMask();
  const { data: evidencias } = useEvidencias();
  const resumos = useMemo(() => resumirEvidencias(evidencias), [evidencias]);
  const usaFontes = useMemo(() => [...resumos.values()].some((r) => r.comFonte), [resumos]);

  const columns: ColumnDef<Projeto>[] = [
    {
      key: "nome",
      header: "Projeto",
      className: "font-medium",
      mobile: "title",
      cell: (p) => (
        <div className="min-w-0">
          <span data-voa={p.id}>{p.nome}</span>
          <LinhaDeApoio projeto={p} />
        </div>
      ),
    },
    {
      key: "etapa",
      header: "Etapa",
      mobile: "badge",
      cell: (p) => (
        <>
          <EtapaSelect
            projetoNome={p.nome}
            etapaId={p.etapa_id}
            statusFallback={p.status}
            etapas={etapas}
            canEdit={canEdit}
            onSelect={(etapaId) => onMoverEtapa(p.id, etapaId)}
          />
          {isMobile && (
            <div className="mt-2 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 text-[13px]">
                <SituacaoProjeto projeto={p} resumo={resumos.get(p.id)} usaFontes={usaFontes} />
                {p.data_previsao && <PrazoProjeto projeto={p} />}
              </div>
              <div className="flex items-end justify-between gap-4">
                <AndamentoProjeto projeto={p} />
                <ResponsaveisProjeto projeto={p} />
              </div>
            </div>
          )}
        </>
      ),
    },
    { key: "andamento", header: "Andamento", cell: (p) => <AndamentoProjeto projeto={p} /> },
    {
      key: "situacao",
      header: "Situação",
      cell: (p) => <SituacaoProjeto projeto={p} resumo={resumos.get(p.id)} usaFontes={usaFontes} />,
    },
    { key: "prazo", header: "Prazo", cell: (p) => <PrazoProjeto projeto={p} /> },
    { key: "responsaveis", header: "Resp.", cell: (p) => <ResponsaveisProjeto projeto={p} /> },
    ...(podeVerValor
      ? [
          {
            key: "contrato",
            header: "Contrato",
            align: "end" as const,
            className: "tabular-nums whitespace-nowrap",
            cell: (p: Projeto) => (
              <>
                {p.valor_contrato ? dinheiro(p.valor_contrato, { decimals: 0 }) : "—"}
                {margens[p.id] !== undefined && (
                  <p className="text-xs text-muted-foreground">Margem {formatPercent(margens[p.id])}</p>
                )}
              </>
            ),
          },
        ]
      : []),
    {
      key: "acoes",
      header: <span className="sr-only">Ações</span>,
      align: "end",
      className: "w-12 px-2",
      mobile: "trailing",
      cell: (p) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Ações de ${p.nome}`}
              className="h-9 w-9 md:h-8 md:w-8"
              onClick={(event) => event.stopPropagation()}
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" onClick={(event) => event.stopPropagation()}>
            <DropdownMenuItem asChild>
              <Link to={`/projetos/${p.id}`}>
                <ExternalLink className="mr-2 h-4 w-4" aria-hidden />
                Abrir projeto completo
              </Link>
            </DropdownMenuItem>
            {canEdit && (
              <>
                <DropdownMenuItem onSelect={() => onEditClick(p)}>
                  <Pencil className="mr-2 h-4 w-4" aria-hidden />
                  Editar
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => onDelete(p.id)}>
                  <Trash2 className="mr-2 h-4 w-4" aria-hidden />
                  Excluir projeto
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <div className="md:rounded-lg md:border md:bg-card">
      <DataTable
        columns={columns}
        data={{ rows: projetos, isPending: false, error: null }}
        rowKey={(p) => p.id}
        onRowClick={onCardClick}
        emptyMessage="Nenhum projeto nesta lista."
        density="compact"
      />
    </div>
  );
}
