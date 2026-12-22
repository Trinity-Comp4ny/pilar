import { Link } from "react-router-dom";
import {
  IconArrowLeft,
  IconCoin,
  IconFileText,
  IconFolder,
  IconHistory,
  IconLayoutDashboard,
  IconListCheck,
  IconMessage,
  IconStack2,
  IconChartGantt,
  IconUserCheck,
  type Icon,
} from "@tabler/icons-react";
import { iconePainel, itemPainel, TITULO_GRUPO } from "@/components/menu/estilos";
import { IndicadorDeslizante } from "@/components/motion/IndicadorDeslizante";
import { PainelDaPagina } from "@/components/menu/PainelDaPagina";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";

interface Secao {
  id: string;
  rotulo: string;
  icone: Icon;
}

const GRUPOS: { titulo: string | null; secoes: Secao[] }[] = [
  { titulo: null, secoes: [{ id: "visao-geral", rotulo: "Visão geral", icone: IconLayoutDashboard }] },
  {
    titulo: "Execução",
    secoes: [
      { id: "disciplinas", rotulo: "Disciplinas", icone: IconStack2 },
      { id: "cronograma", rotulo: "Cronograma", icone: IconChartGantt },
      { id: "tarefas", rotulo: "Tarefas", icone: IconListCheck },
      { id: "atividades", rotulo: "Atividades", icone: IconMessage },
      { id: "arquivos", rotulo: "Arquivos", icone: IconFolder },
    ],
  },
  {
    titulo: "Contrato",
    secoes: [
      { id: "escopo", rotulo: "Escopo e aditivos", icone: IconFileText },
      { id: "pagamentos", rotulo: "Pagamentos", icone: IconCoin },
      { id: "cliente", rotulo: "Cliente", icone: IconUserCheck },
      { id: "historico", rotulo: "Histórico", icone: IconHistory },
    ],
  },
];

function VoltarParaProjetos() {
  return (
    <Link to="/projetos" className={itemPainel(false)}>
      <IconArrowLeft className={iconePainel(false)} />
      Todos os projetos
    </Link>
  );
}

interface PainelProjetoProps {
  nome: string;
  cliente?: string;
  /** Progresso do projeto, de 0 a 100. */
  progresso: number;
  secaoAtiva: string;
  /** Seções que a pessoa pode abrir (a de arquivos é opcional por empresa). */
  oculta?: (id: string) => boolean;
  contadores?: Record<string, number | undefined>;
  onAbrir: (id: string) => void;
}

/** Menu do projeto aberto, no painel lateral: quem é o projeto, quanto andou e as seções dele. */
export function PainelProjeto({
  nome,
  cliente,
  progresso,
  secaoAtiva,
  oculta,
  contadores = {},
  onAbrir,
}: PainelProjetoProps) {
  const pct = Math.round(progresso);
  return (
    <PainelDaPagina>
      <VoltarParaProjetos />
      <div className="px-2.5 pb-3 pt-2">
        <p className="line-clamp-2 text-sm font-medium text-ink" title={nome}>
          {nome}
        </p>
        {cliente && <p className="truncate text-[13px] text-muted-foreground">{cliente}</p>}
        <div className="mt-2.5 flex items-center gap-2.5">
          <Progress value={pct} aria-label="Andamento do projeto" className="h-1.5 flex-1 bg-black/5" />
          <span className="text-[13px] tabular-nums text-muted-foreground">{pct}%</span>
        </div>
      </div>
      <nav aria-label="Seções do projeto" className="relative isolate">
        <IndicadorDeslizante className="rounded-control bg-brand-soft" />
        {GRUPOS.map(({ titulo, secoes }) => (
          <div key={titulo ?? "inicio"} className="space-y-px pb-2">
            {titulo && <p className={TITULO_GRUPO}>{titulo}</p>}
            {secoes
              .filter(({ id }) => !oculta?.(id))
              .map(({ id, rotulo, icone: Icone }) => {
                const ativa = id === secaoAtiva;
                const total = contadores[id] ?? 0;
                return (
                  <Link
                    key={id}
                    to={{ hash: id }}
                    replace
                    onClick={() => onAbrir(id)}
                    data-ativo={ativa}
                    aria-current={ativa ? "page" : undefined}
                    className={itemPainel(ativa)}
                  >
                    <Icone className={iconePainel(ativa)} />
                    <span className="flex-1 truncate">{rotulo}</span>
                    {total > 0 && <span className="text-[13px] tabular-nums text-muted-foreground">{total}</span>}
                  </Link>
                );
              })}
          </div>
        ))}
      </nav>
    </PainelDaPagina>
  );
}

/** Enquanto o projeto carrega: segura o lugar para o menu do módulo não piscar antes. */
export function PainelProjetoCarregando() {
  return (
    <PainelDaPagina>
      <VoltarParaProjetos />
      <div className="space-y-2 px-2.5 pt-2" aria-hidden>
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-1.5 w-full" />
      </div>
    </PainelDaPagina>
  );
}
