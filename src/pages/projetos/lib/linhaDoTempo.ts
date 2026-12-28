import type { DisciplinaComentario } from "@/types/projetos";
import type { ProjetoTimelineEvento, ProjetoTimelineTipo } from "../hooks/useProjetoTimeline";

export const TIPO_LABEL: Record<ProjetoTimelineTipo, string> = {
  projeto_iniciado: "Projeto iniciado",
  projeto_concluido: "Projeto concluído",
  status_alterado: "Status alterado",
  disciplina_iniciada: "Disciplina iniciada",
  disciplina_concluida: "Disciplina concluída",
  pausa_iniciada: "Disciplina pausada",
  pausa_retomada: "Disciplina retomada",
  revisao_registrada: "Revisão registrada",
  revisao_concluida: "Revisão concluída",
  visita: "Visita registrada",
  suporte: "Suporte registrado",
  aditivo_criado: "Aditivo criado",
  aditivo_rejeitado: "Aditivo rejeitado",
  aditivo_cobranca: "Cobrança do aditivo registrada",
  aditivo_aceite: "Aceite comercial do cliente registrado",
  aditivo_enviado: "Aditivo enviado ao cliente",
  aditivo_resposta: "Cliente respondeu o aditivo",
  portal_entrega_publicada: "Entrega publicada",
  escopo_alterado: "Aditivo aprovado",
  portal_proposta_aprovada: "Proposta aprovada pelo cliente",
  portal_entrega_aprovada: "Entrega aprovada pelo cliente",
  portal_entrega_revisao_solicitada: "Cliente pediu revisão",
  projeto_pausado: "Projeto pausado",
  projeto_retomado: "Projeto retomado",
  portal_acesso_concedido: "Acesso ao portal liberado",
};

export type Recorte = "tudo" | "comentarios" | "revisoes" | "visitas" | "cliente" | "aditivos" | "andamento";
type Grupo = Exclude<Recorte, "tudo" | "comentarios">;

export const RECORTES: { value: Recorte; label: string }[] = [
  { value: "tudo", label: "Tudo" },
  { value: "comentarios", label: "Comentários" },
  { value: "revisoes", label: "Revisões" },
  { value: "visitas", label: "Visitas e suporte" },
  { value: "cliente", label: "Cliente" },
  { value: "aditivos", label: "Aditivos" },
  { value: "andamento", label: "Andamento" },
];

/** Em qual recorte cada registro aparece. */
export function grupoDoTipo(tipo: ProjetoTimelineTipo): Grupo {
  if (tipo.startsWith("revisao_")) return "revisoes";
  if (tipo === "visita" || tipo === "suporte") return "visitas";
  if (tipo.startsWith("portal_")) return "cliente";
  if (tipo.startsWith("aditivo_") || tipo === "escopo_alterado") return "aditivos";
  return "andamento";
}

const TIPOS = Object.keys(TIPO_LABEL) as ProjetoTimelineTipo[];

export const tiposDoRecorte = (recorte: Recorte): ProjetoTimelineTipo[] | undefined =>
  recorte === "tudo" || recorte === "comentarios" ? undefined : TIPOS.filter((t) => grupoDoTipo(t) === recorte);

export type ItemDaLinha =
  { quando: string; evento: ProjetoTimelineEvento } | { quando: string; comentario: DisciplinaComentario };

/**
 * Eventos e comentários juntos, do mais novo para o mais antigo. Os eventos vêm por página: enquanto
 * houver página anterior, comentário mais velho que o último evento carregado espera a vez dele, senão
 * apareceria fora de ordem.
 */
export function montarLinhaDoTempo(
  eventos: ProjetoTimelineEvento[],
  comentarios: DisciplinaComentario[],
  temMais: boolean
): ItemDaLinha[] {
  const corte = temMais ? eventos.at(-1)?.ocorridoEm : undefined;
  const momento = (iso: string) => new Date(iso).getTime();
  return [
    ...eventos.map((evento) => ({ quando: evento.ocorridoEm, evento })),
    ...comentarios
      .filter((c) => !corte || momento(c.data) >= momento(corte))
      .map((comentario) => ({ quando: comentario.data, comentario })),
  ].sort((a, b) => momento(b.quando) - momento(a.quando));
}

/** O mesmo recorte de datas da consulta do histórico (dia inteiro, horário de Brasília). */
export const comentariosDoPeriodo = (comentarios: DisciplinaComentario[], inicio?: string, fim?: string) =>
  comentarios.filter((c) => {
    const t = new Date(c.data).getTime();
    return (
      (!inicio || t >= new Date(`${inicio}T00:00:00-03:00`).getTime()) &&
      (!fim || t <= new Date(`${fim}T23:59:59.999-03:00`).getTime())
    );
  });
