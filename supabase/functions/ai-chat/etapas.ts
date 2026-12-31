/** O que a tela mostra enquanto o agente trabalha: sempre um passo que está acontecendo de fato. */
import { FONTES } from "../_shared/consulta-dados/catalogo.ts";
import type { Observacao } from "./investigar.ts";
import { type Agente, AGENTE_LABEL } from "./schemas.ts";

export const ESCREVENDO = "Escrevendo a resposta";
export const AJUSTANDO = "Ajustando a resposta";
export const CONFERINDO = "Conferindo os números";

const FONTE_DA_FERRAMENTA: Record<string, string> = {
  listar_pendencias: "pendências",
  listar_recebimentos: "recebimentos",
  listar_pagamentos: "pagamentos",
  listar_projetos: "projetos",
  detalhar_projeto: "projetos",
  listar_tarefas_obra: "tarefas das obras",
  listar_leads: "leads",
};

type Chamada = Pick<Observacao, "ferramenta" | "args">;

function fonteDe({ ferramenta, args }: Chamada): string | undefined {
  if (ferramenta === "consultar_dados") return FONTES[String(args.fonte)]?.titulo;
  if (ferramenta === "ler_arquivo") return String(args.arquivo);
  if (ferramenta === "consultar_arquivo") return args.arquivo ? String(args.arquivo) : "a planilha";
  if (ferramenta === "resumo_da_area") return args.area ? `resumo de ${args.area}` : undefined;
  return FONTE_DA_FERRAMENTA[ferramenta];
}

const juntar = (nomes: string[]) =>
  nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}` : nomes[0];

const nomesDe = (chamadas: Chamada[]) => [...new Set(chamadas.map(fonteDe).filter((f): f is string => Boolean(f)))];

export function quemAssumiu(agente: Agente): string {
  return agente === "geral" ? "Buscando a resposta" : `${AGENTE_LABEL[agente].replace(/^Agente (de )?/, "")} assumiu`;
}

export function textoDaConsulta(chamadas: Chamada[]): string | null {
  const nomes = nomesDe(chamadas);
  if (nomes.length > 0) return `Consultando ${juntar(nomes.slice(0, 2))}`;
  return chamadas.some((c) => c.ferramenta === "calcular") ? "Fazendo a conta" : null;
}

/** O arquivo da conversa vai em toda pergunta: só conta como fonte quando nada mais foi consultado. */
export function fontesUsadas(observacoes: Observacao[]): string[] {
  const certas = observacoes.filter((o) => !o.erro);
  const consultas = certas.filter((o) => o.ferramenta !== "ler_arquivo");
  return nomesDe(consultas.length > 0 ? consultas : certas).slice(0, 3);
}
