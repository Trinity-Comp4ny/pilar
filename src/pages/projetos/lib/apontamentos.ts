import type { StatusTone } from "@/lib/status";

export type Situacao =
  "aberto" | "em_analise" | "em_correcao" | "aguardando_validacao" | "resolvido" | "reaberto" | "cancelado";
export type Prioridade = "critica" | "alta" | "media" | "baixa";
export type Acao = "comentar" | "analisar" | "iniciar" | "responder" | "validar" | "devolver" | "reabrir" | "cancelar";

export interface Apontamento {
  id: string;
  numero: number;
  titulo: string;
  descricao: string | null;
  categoria: string;
  prioridade: Prioridade;
  situacao: Situacao;
  local: string | null;
  evidencia: string | null;
  responsavel_id: string | null;
  prazo: string | null;
  documento_versao_id: string | null;
  apontamento_disciplinas: { disciplina_id: string; respondida_em: string | null }[];
}

export const SITUACAO: Record<Situacao, { label: string; tom: StatusTone }> = {
  aberto: { label: "Aberto", tom: "neutral" },
  em_analise: { label: "Em análise", tom: "info" },
  em_correcao: { label: "Em correção", tom: "warning" },
  aguardando_validacao: { label: "Aguardando validação", tom: "highlight" },
  resolvido: { label: "Resolvido", tom: "positive" },
  reaberto: { label: "Reaberto", tom: "danger" },
  cancelado: { label: "Cancelado", tom: "neutral" },
};

export const PRIORIDADES: { value: Prioridade; label: string; tom: StatusTone }[] = [
  { value: "critica", label: "Crítica", tom: "danger" },
  { value: "alta", label: "Alta", tom: "attention" },
  { value: "media", label: "Média", tom: "info" },
  { value: "baixa", label: "Baixa", tom: "neutral" },
];
export const prioridadeDef = (p: Prioridade) => PRIORIDADES.find((x) => x.value === p) ?? PRIORIDADES[2];
export const PRIORIDADE_ORDEM: Record<Prioridade, number> = { critica: 0, alta: 1, media: 2, baixa: 3 };

export const CATEGORIAS = [
  { value: "interferencia", label: "Interferência" },
  { value: "divergencia", label: "Divergência entre disciplinas" },
  { value: "falta_informacao", label: "Falta de informação" },
  { value: "graficacao", label: "Falha de graficação" },
  { value: "definicao", label: "Definição" },
  { value: "pedido_cliente", label: "Pedido do cliente" },
];
export const categoriaLabel = (c: string) => CATEGORIAS.find((x) => x.value === c)?.label ?? c;

export const COLUNAS: { titulo: string; situacoes: Situacao[] }[] = [
  { titulo: "Abertos", situacoes: ["aberto", "reaberto"] },
  { titulo: "Em análise", situacoes: ["em_analise"] },
  { titulo: "Em correção", situacoes: ["em_correcao"] },
  { titulo: "Para validar", situacoes: ["aguardando_validacao"] },
  { titulo: "Resolvidos", situacoes: ["resolvido"] },
];

export const codigo = (numero: number) => `AP-${String(numero).padStart(3, "0")}`;

export const estaAberto = (a: Pick<Apontamento, "situacao">) =>
  a.situacao !== "resolvido" && a.situacao !== "cancelado";

/** Vencido espera alguém corrigir: o que já foi respondido depende da coordenação, não do prazo. */
export const estaVencido = (a: Pick<Apontamento, "situacao" | "prazo">, hoje: string) =>
  estaAberto(a) && a.situacao !== "aguardando_validacao" && !!a.prazo && a.prazo < hoje;

export type Recorte = "abertos" | "criticos" | "vencidos" | "validar" | "resolvidos";
export const RECORTES: {
  value: Recorte;
  label: string;
  apoio: string;
  vale: (a: Apontamento, hoje: string) => boolean;
}[] = [
  { value: "abertos", label: "Abertos", apoio: "ainda não resolvidos", vale: estaAberto },
  {
    value: "criticos",
    label: "Críticos",
    apoio: "prioridade máxima",
    vale: (a) => estaAberto(a) && a.prioridade === "critica",
  },
  { value: "vencidos", label: "Vencidos", apoio: "prazo antes de hoje", vale: estaVencido },
  {
    value: "validar",
    label: "Para validar",
    apoio: "a coordenação confere",
    vale: (a) => a.situacao === "aguardando_validacao",
  },
  { value: "resolvidos", label: "Resolvidos", apoio: "validados", vale: (a) => a.situacao === "resolvido" },
];

export interface FiltroApontamentos {
  recorte: Recorte | null;
  disciplina: string;
  responsavel: string;
  busca: string;
}

/** Abertos primeiro, depois prioridade, depois prazo (sem prazo por último). */
export function filtrarApontamentos(lista: Apontamento[], f: FiltroApontamentos, hoje: string): Apontamento[] {
  const recorte = RECORTES.find((r) => r.value === f.recorte);
  const busca = f.busca.trim().toLowerCase();
  return lista
    .filter(
      (a) =>
        (!recorte || recorte.vale(a, hoje)) &&
        (f.disciplina === "todas" || a.apontamento_disciplinas.some((d) => d.disciplina_id === f.disciplina)) &&
        (f.responsavel === "todos" || (a.responsavel_id ?? "sem") === f.responsavel) &&
        (!busca || `${codigo(a.numero)} ${a.titulo} ${a.local ?? ""}`.toLowerCase().includes(busca))
    )
    .sort(
      (a, b) =>
        Number(estaAberto(b)) - Number(estaAberto(a)) ||
        PRIORIDADE_ORDEM[a.prioridade] - PRIORIDADE_ORDEM[b.prioridade] ||
        (a.prazo ?? "9999").localeCompare(b.prazo ?? "9999") ||
        a.numero - b.numero
    );
}

/** O que cada pessoa pode fazer agora. O banco repete a regra. */
export function acoesPossiveis(situacao: Situacao, coordena: boolean): Acao[] {
  switch (situacao) {
    case "aberto":
    case "reaberto":
      return ["iniciar", "analisar"];
    case "em_analise":
      return ["iniciar"];
    case "em_correcao":
      return ["responder"];
    case "aguardando_validacao":
      return coordena ? ["validar", "devolver"] : [];
    default:
      return coordena ? ["reabrir"] : [];
  }
}

export const ACAO_LABEL: Record<Exclude<Acao, "comentar">, string> = {
  analisar: "Analisar",
  iniciar: "Iniciar correção",
  responder: "Enviar para validação",
  validar: "Validar e resolver",
  devolver: "Devolver",
  reabrir: "Reabrir",
  cancelar: "Cancelar apontamento",
};
export const PEDE_MOTIVO: Acao[] = ["devolver", "reabrir", "cancelar", "comentar"];

const FEITO: Record<string, string> = {
  criou: "criou o apontamento",
  editou: "editou o apontamento",
  comentar: "comentou",
  analisar: "passou para Em análise",
  iniciar: "iniciou a correção",
  responder: "respondeu",
  validar: "validou e resolveu",
  devolver: "devolveu",
  reabrir: "reabriu",
  cancelar: "cancelou",
  cobrou: "cobrou o prazo vencido",
  vinculou: "vinculou um trecho",
};
export function eventoTexto(e: { acao: string; detalhe: string | null }): string {
  if (e.detalhe && e.acao === "responder") return `respondeu por ${e.detalhe}`;
  const feito = FEITO[e.acao] ?? e.acao;
  return e.detalhe ? `${feito} (${e.detalhe})` : feito;
}
