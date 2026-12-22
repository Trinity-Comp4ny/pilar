import { differenceInCalendarDays, parseISO } from "date-fns";
import type { Proposta } from "@/hooks/usePropostas";
import type { RetornoDaProposta } from "./retorno";

export type Segmento = "abertas" | "aceitas" | "recusadas" | "todas";
export type Ordem = "passo" | "valor" | "criacao" | "validade" | "titulo";

/** O que a lista precisa saber das versões em PDF para dizer se o cliente viu. */
export type VersaoVista = {
  proposta_id: string;
  link_token: string | null;
  enviado_em: string | null;
  ultima_abertura_em: string | null;
};

export type Passo = {
  texto: string;
  /** Data que ordena e aparece ao lado do texto; nulo quando não há prazo. */
  quando: string | null;
  tom: "normal" | "alerta" | "encerrado";
};

export function statusDaProposta(p: Pick<Proposta, "status" | "validade">, hoje: string): string {
  if (p.validade && p.validade < hoje && (p.status === "rascunho" || p.status === "enviada")) return "expirada";
  return p.status;
}

export function noSegmento(status: string, segmento: Segmento): boolean {
  if (segmento === "todas") return true;
  if (segmento === "aceitas") return status === "aceita";
  if (segmento === "recusadas") return status === "recusada";
  return status !== "aceita" && status !== "recusada";
}

/** Ainda em jogo: só essas entram na soma do topo. */
export const emAberto = (status: string) => noSegmento(status, "abertas");

export function proximoPasso(p: Proposta, hoje: string, retorno?: RetornoDaProposta): Passo {
  const status = statusDaProposta(p, hoje);
  if (status === "aceita") {
    return { texto: p.projeto_id ? "Virou projeto" : "Converter em projeto", quando: null, tom: "encerrado" };
  }
  if (status === "recusada") return { texto: "—", quando: null, tom: "encerrado" };
  if (status === "expirada") return { texto: "Venceu", quando: p.validade, tom: "alerta" };
  // O que foi combinado no lead manda mais que a regra geral.
  if (p.lead_proximo_passo) {
    const quando = p.lead_proximo_passo_em ?? null;
    return { texto: p.lead_proximo_passo, quando, tom: quando && quando < hoje ? "alerta" : "normal" };
  }
  if (status === "rascunho") {
    return { texto: p.valor_proposto ? "Enviar ao cliente" : "Terminar valores", quando: null, tom: "normal" };
  }
  if (retorno?.respondida_em) return { texto: "Cliente respondeu", quando: null, tom: "normal" };
  // Retorno depois da validade não ajuda: aí o que importa é o vencimento.
  if (retorno?.retorno_em && (!p.validade || retorno.retorno_em <= p.validade)) {
    return {
      texto: "Retomar contato",
      quando: retorno.retorno_em,
      tom: retorno.retorno_em <= hoje ? "alerta" : "normal",
    };
  }
  return { texto: p.validade ? "Vence" : "Aguardar resposta", quando: p.validade, tom: "normal" };
}

/** "hoje", "ontem", "há 3 dias", "não abriu" ou "—" quando nada foi publicado. */
export function clienteViu(versoes: VersaoVista[], hoje: string): string {
  const aberturas = versoes.map((v) => v.ultima_abertura_em).filter((d): d is string => !!d);
  if (aberturas.length === 0) return versoes.some((v) => v.link_token || v.enviado_em) ? "não abriu" : "—";
  const dias = differenceInCalendarDays(parseISO(hoje), new Date(aberturas.sort().at(-1) as string));
  if (dias <= 0) return "hoje";
  return dias === 1 ? "ontem" : `há ${dias} dias`;
}

export function ordenarPropostas(
  lista: Proposta[],
  ordem: Ordem,
  hoje: string,
  retornos?: Map<string, RetornoDaProposta>
): Proposta[] {
  const SEM_DATA = "9999-12-31";
  const chavePasso = (p: Proposta) => {
    const passo = proximoPasso(p, hoje, retornos?.get(p.id));
    // Encerradas por último; entre as abertas, o prazo mais próximo primeiro.
    return `${passo.tom === "encerrado" ? 1 : 0}${passo.quando ?? SEM_DATA}`;
  };
  const comparar: Record<Ordem, (a: Proposta, b: Proposta) => number> = {
    passo: (a, b) => chavePasso(a).localeCompare(chavePasso(b)),
    valor: (a, b) => (b.valor_proposto ?? 0) - (a.valor_proposto ?? 0),
    criacao: (a, b) => b.created_at.localeCompare(a.created_at),
    validade: (a, b) => (a.validade ?? SEM_DATA).localeCompare(b.validade ?? SEM_DATA),
    titulo: (a, b) => a.titulo.localeCompare(b.titulo, "pt-BR", { numeric: true }),
  };
  return [...lista].sort(comparar[ordem]);
}
