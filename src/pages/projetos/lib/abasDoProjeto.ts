import {
  Activity,
  DollarSign,
  FileStack,
  GanttChart,
  GitBranch,
  Layers,
  LayoutDashboard,
  ListTodo,
  MessageSquareWarning,
  ScrollText,
  Send,
  Table as TableIcon,
} from "lucide-react";
import type { SectionTab } from "@/components/SectionTabs";
import type { ViewOption } from "@/components/ViewSwitcher";

export const PROJETO_TABS: SectionTab[] = [
  { id: "visao-geral", label: "Visão geral", icon: LayoutDashboard },
  { id: "cronograma", label: "Cronograma", icon: GanttChart },
  { id: "disciplinas", label: "Disciplinas", icon: Layers },
  { id: "coordenacao", label: "Coordenação", icon: MessageSquareWarning },
  { id: "documentos", label: "Documentos", icon: FileStack },
  { id: "tarefas", label: "Tarefas", icon: ListTodo },
  { id: "escopo", label: "Escopo e aditivos", icon: ScrollText },
  { id: "financeiro", label: "Financeiro", icon: DollarSign },
  { id: "cliente", label: "Cliente", icon: Send },
  { id: "atividade", label: "Atividade", icon: Activity },
];

export type DisciplinaView = "tabela" | "fluxo";

export const DISCIPLINA_VISOES: ViewOption<DisciplinaView>[] = [
  { value: "tabela", label: "Tabela", icon: TableIcon },
  { value: "fluxo", label: "Fluxo", icon: GitBranch },
];

/** Endereços antigos, que seguem em avisos e e-mails já enviados. */
const ENDERECO_ANTIGO: Record<string, string> = {
  atividades: "atividade",
  historico: "atividade",
  pagamentos: "financeiro",
  solicitacoes: "cliente",
};

/** Google Drive do projeto: uma visão de Documentos, com endereço próprio (a conexão volta para ele). */
export const HASH_DRIVE = "#arquivos";

/** `drive`: a empresa tem a feature `projeto_arquivos`. */
export function abaDoEndereco(hash: string, drive: boolean): string {
  if (hash === HASH_DRIVE) return drive ? "documentos" : "visao-geral";
  const id = hash.replace("#", "");
  const atual = ENDERECO_ANTIGO[id] ?? id;
  return PROJETO_TABS.some((a) => a.id === atual) ? atual : "visao-geral";
}
