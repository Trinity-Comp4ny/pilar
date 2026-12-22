import {
  IconCoin,
  IconFileText,
  IconFiles,
  IconFolder,
  IconHistory,
  IconLayoutDashboard,
  IconListCheck,
  IconMessage,
  IconMessageReport,
  IconStack2,
  IconChartGantt,
  IconUserCheck,
} from "@tabler/icons-react";
import { PainelDeSecoes, PainelDeSecoesCarregando, type GrupoDeSecoes } from "@/components/menu/PainelDeSecoes";

const GRUPOS: GrupoDeSecoes[] = [
  { titulo: null, secoes: [{ id: "visao-geral", rotulo: "Visão geral", icone: IconLayoutDashboard }] },
  {
    titulo: "Execução",
    secoes: [
      { id: "disciplinas", rotulo: "Disciplinas", icone: IconStack2 },
      { id: "cronograma", rotulo: "Cronograma", icone: IconChartGantt },
      { id: "coordenacao", rotulo: "Coordenação", icone: IconMessageReport },
      { id: "documentos", rotulo: "Documentos", icone: IconFiles },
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

const VOLTAR = { to: "/projetos", rotulo: "Todos os projetos" };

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

/** Menu do projeto aberto, no painel lateral. */
export function PainelProjeto({ cliente, ...props }: PainelProjetoProps) {
  return (
    <PainelDeSecoes
      {...props}
      subtitulo={cliente}
      voltar={VOLTAR}
      grupos={GRUPOS}
      rotuloProgresso="Andamento do projeto"
      rotuloSecoes="Seções do projeto"
      enderecoDe={(id) => ({ hash: id })}
    />
  );
}

export function PainelProjetoCarregando() {
  return <PainelDeSecoesCarregando voltar={VOLTAR} />;
}
