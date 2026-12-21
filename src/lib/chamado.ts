import { Bug, CircleHelp, KeyRound, Lightbulb, MessageSquare, Wallet, type LucideIcon } from "lucide-react";

export const ATENDIMENTOS = [
  "novo",
  "em_atendimento",
  "aguardando_cliente",
  "aguardando_pilar",
  "resolvido",
  "encerrado",
] as const;

export const CATEGORIAS = [
  { value: "bug", label: "Problema" },
  { value: "sugestao", label: "Sugestão" },
  { value: "duvida", label: "Dúvida" },
  { value: "acesso", label: "Conta e acesso" },
  { value: "financeiro", label: "Financeiro" },
  { value: "outro", label: "Outro" },
];

export const PRIORIDADES = [
  { value: "baixa", label: "Baixa" },
  { value: "normal", label: "Normal" },
  { value: "alta", label: "Alta" },
  { value: "urgente", label: "Urgente" },
];

const ICONES: Record<string, LucideIcon> = {
  bug: Bug,
  sugestao: Lightbulb,
  duvida: CircleHelp,
  acesso: KeyRound,
  financeiro: Wallet,
};

export const iconeDaCategoria = (categoria: string): LucideIcon => ICONES[categoria] ?? MessageSquare;

export const rotuloDe = (opcoes: { value: string; label: string }[], valor: string) =>
  opcoes.find((o) => o.value === valor)?.label ?? valor;

type ComData = { created_at: string };

/** Mensagens e mudanças de status numa linha do tempo só, na ordem em que aconteceram. */
export function intercalar<M extends ComData, E extends ComData>(mensagens: M[], eventos: E[]) {
  return [
    ...mensagens.map((item) => ({ tipo: "mensagem" as const, item })),
    ...eventos.map((item) => ({ tipo: "evento" as const, item })),
  ].sort((a, b) => a.item.created_at.localeCompare(b.item.created_at));
}
