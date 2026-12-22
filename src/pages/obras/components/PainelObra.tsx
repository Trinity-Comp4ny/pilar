import {
  IconBox,
  IconCalendarTime,
  IconClipboardText,
  IconFileText,
  IconHelmet,
  IconLayoutDashboard,
  IconListCheck,
  IconRulerMeasure,
  IconScale,
  IconUserCheck,
  IconWallet,
} from "@tabler/icons-react";
import { PainelDeSecoes, PainelDeSecoesCarregando, type GrupoDeSecoes } from "@/components/menu/PainelDeSecoes";

const GRUPOS: GrupoDeSecoes[] = [
  { titulo: null, secoes: [{ id: "timeline", rotulo: "Visão geral", icone: IconLayoutDashboard }] },
  {
    titulo: "Execução",
    secoes: [
      { id: "diario", rotulo: "Diário", icone: IconClipboardText },
      { id: "cronograma", rotulo: "Cronograma", icone: IconCalendarTime },
      { id: "projeto", rotulo: "Projeto", icone: IconRulerMeasure },
      { id: "tarefas", rotulo: "Tarefas", icone: IconListCheck },
    ],
  },
  {
    titulo: "Custos",
    secoes: [
      { id: "conta", rotulo: "Financeiro", icone: IconWallet },
      { id: "cotacoes", rotulo: "Cotações", icone: IconScale },
      { id: "estoque", rotulo: "Estoque", icone: IconBox },
    ],
  },
  {
    titulo: "Prestação de contas",
    secoes: [
      { id: "relatorios", rotulo: "Relatórios", icone: IconFileText },
      { id: "cliente", rotulo: "Cliente", icone: IconUserCheck },
      { id: "acessos", rotulo: "Acessos", icone: IconHelmet },
    ],
  },
];

const VOLTAR = { to: "/obras", rotulo: "Todas as obras" };

interface PainelObraProps {
  nome: string;
  /** Projeto ligado à obra, quando há. */
  projeto?: string;
  /** Avanço físico, de 0 a 100. */
  avanco: number;
  secaoAtiva: string;
  /** Ids das seções liberadas: a mesma lista das abas da página. */
  secoes: string[];
}

/** Menu da obra aberta, no painel lateral. */
export function PainelObra({ nome, projeto, avanco, secaoAtiva, secoes }: PainelObraProps) {
  return (
    <PainelDeSecoes
      voltar={VOLTAR}
      nome={nome}
      subtitulo={projeto}
      progresso={avanco}
      rotuloProgresso="Avanço da obra"
      rotuloSecoes="Seções da obra"
      grupos={GRUPOS}
      secaoAtiva={secaoAtiva}
      oculta={(id) => !secoes.includes(id)}
      enderecoDe={(id) => ({ search: `?tab=${id}` })}
    />
  );
}

export function PainelObraCarregando() {
  return <PainelDeSecoesCarregando voltar={VOLTAR} />;
}
