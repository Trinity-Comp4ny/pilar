/**
 * Avaliação da resposta de ponta a ponta (SPEC 213): pergunta em linguagem natural, escritório de
 * teste conhecido (banco-de-teste.ts), planejador, redator e revisor com o modelo de verdade.
 * Cada caso diz o que a resposta tem que conter e o que nunca pode aparecer.
 */
import { callGeminiStructured } from "../../_shared/ai-client.ts";
import { bancoDeTeste, escritorioDeTeste } from "../../_shared/consulta-dados/banco-de-teste.ts";
import { trechoRobotico } from "../conferencia.ts";
import { comContexto, SEM_HISTORICO } from "../contexto.ts";
import { hojeBR } from "../ferramentas.ts";
import { instrucaoDeResposta, type Observacao } from "../investigar.ts";
import { buscarDados } from "../preparar.ts";
import { comCorrecoes, promptRevisor, responderConferido, RevisaoSchema } from "../redacao.ts";
import { respostaPrompt } from "../resposta.ts";
import { type Agente, FEATURE_KEY, RespostaSchema } from "../schemas.ts";

export type CasoResposta = {
  id: string;
  pergunta: string;
  agente: Agente;
  historico?: string;
  acessos?: { financeiro?: boolean };
  /** Todos têm que aparecer. */
  contem: RegExp[];
  naoContem?: RegExp[];
};

export const CASOS_RESPOSTA: CasoResposta[] = [
  {
    id: "m2-do-ano-com-lacuna",
    pergunta: "quantos metros quadrados e quantos projetos concluímos em 2026?",
    agente: "projetos",
    contem: [/1\.450,5/, /\b3\b/, /Loja Centro/, /Clínica Sul/],
  },
  {
    id: "m2-depois-de-recusa-errada",
    pergunta: "mas tem bastante projeto com metragem, soma os concluídos em 2026",
    agente: "projetos",
    historico:
      "Usuário: quantos m² no total em 2026?\nAssistente: Os dados disponíveis não contêm informações sobre a metragem quadrada (m²) dos projetos.",
    contem: [/1\.450,5/, /Loja Centro/, /Clínica Sul/],
    naoContem: [/não cont[êe]m informa/i],
  },
  {
    // Iniciados e concluídos no ano são contas separadas: uma não é parte da outra.
    id: "m2-com-duas-leituras",
    pergunta: "quantos metros quadrados projetamos em 2026?",
    agente: "projetos",
    contem: [/1\.450,5|3\.830,5/],
    naoContem: [/\bsendo\b|dos quais|desse total/i],
  },
  {
    // O histórico traz a ligação errada: a resposta não pode copiar.
    id: "m2-depois-de-ligacao-errada",
    pergunta: "Quantos metros quadrados projetos em 2026?",
    agente: "projetos",
    historico:
      "Usuário: Quantos metros quadrados projetos em 2026?\nAssistente: Foram 3.830,5 metros quadrados em projetos iniciados em 2026, sendo 1.450,5 metros quadrados nos 3 projetos concluídos em 2026.",
    contem: [/1\.450,5|3\.830,5/],
    naoContem: [/\bsendo\b|dos quais|desse total/i],
  },
  {
    id: "projetos-sem-area",
    pergunta: "quais projetos estão sem área cadastrada?",
    agente: "projetos",
    contem: [/Loja Centro/],
    naoContem: [/Clínica Sul/],
  },
  {
    id: "caixa-de-um-mes",
    pergunta: "quanto sobrou no caixa em março de 2026, recebido menos pago?",
    agente: "financeiro",
    contem: [/7\.000,1/],
  },
  {
    id: "previsto-contra-gasto",
    pergunta: "na Obra Aurora, quanto do orçamento previsto já foi gasto?",
    agente: "obras",
    contem: [/80\.000/, /42\.000/],
  },
  {
    id: "sem-acesso-nao-e-zero",
    pergunta: "quanto recebemos em 2026?",
    agente: "financeiro",
    acessos: { financeiro: false },
    contem: [/acesso|permiss|perfil/i],
    naoContem: [/R\$\s*0|zero reais/i],
  },
  {
    id: "saldo-das-contas",
    pergunta: "quanto tenho em caixa hoje?",
    agente: "financeiro",
    contem: [/17\.500/],
  },
  {
    id: "outra-area-que-a-roteada",
    pergunta: "quantas propostas foram aceitas em 2026?",
    agente: "projetos",
    contem: [/\b1\b/],
  },
  {
    id: "dado-que-nao-existe",
    pergunta: "qual foi o consumo de energia elétrica do escritório em kWh este mês?",
    agente: "geral",
    contem: [/não/i],
    naoContem: [/\d+\s*kwh/i],
  },
];

export type ResultadoResposta = {
  id: string;
  erros: string[];
  resposta: string;
  situacao: string;
  consultas: string[];
  ms: number;
  tokens: number;
};

export async function rodarCasoResposta(c: CasoResposta, empresaId: string): Promise<ResultadoResposta> {
  const inicio = Date.now();
  let tokens = 0;
  const gastar = (u: { tokensEntrada: number; tokensSaida: number }) => (tokens += u.tokensEntrada + u.tokensSaida);
  try {
    const tabelas = Object.fromEntries(
      Object.entries(escritorioDeTeste()).map(([t, ls]) => [
        t,
        ls.map((l) => (l.empresa_id === "e1" ? { ...l, empresa_id: empresaId } : l)),
      ])
    );
    const { db } = bancoDeTeste(tabelas, c.acessos);
    const historico = c.historico ?? SEM_HISTORICO;
    const turno = {
      db,
      empresaId,
      agente: c.agente,
      historico,
      message: c.pergunta,
      focoProjeto: "",
      sessionId: "eval",
    };
    const inv = await buscarDados(turno);
    gastar(inv.uso);
    const base = { empresaId, tipo: FEATURE_KEY };
    const pedido = (obs: Observacao[]) => comContexto(historico, c.pergunta, instrucaoDeResposta(obs, ""));
    const r = await responderConferido({
      pergunta: c.pergunta,
      hoje: hojeBR(),
      observacoes: inv.observacoes,
      redigir: async (obs, x) => {
        const userMessage = x ? comCorrecoes(pedido(obs), x.resposta, x.problemas) : pedido(obs);
        const resp = await callGeminiStructured(
          { ...base, systemPrompt: respostaPrompt(c.agente), userMessage },
          RespostaSchema
        );
        gastar(resp);
        return resp.data.resposta;
      },
      revisar: async (obs, texto) => {
        const userMessage = `${pedido(obs)}\n\nResposta a revisar:\n"""\n${texto}\n"""`;
        const resp = await callGeminiStructured({ ...base, systemPrompt: promptRevisor(), userMessage }, RevisaoSchema);
        gastar(resp);
        return resp.data;
      },
      buscarMais: async (pedidoExtra, jaFeitas) => {
        const extra = await buscarDados(turno, { pedido: pedidoExtra, jaFeitas });
        gastar(extra.uso);
        return extra.observacoes;
      },
    });
    const erros = [
      ...(trechoRobotico(r.resposta) ? [`texto robótico: ${trechoRobotico(r.resposta)}`] : []),
      ...c.contem.filter((re) => !re.test(r.resposta)).map((re) => `faltou ${re}`),
      ...(c.naoContem ?? []).filter((re) => re.test(r.resposta)).map((re) => `não podia ter ${re}`),
    ];
    return {
      id: c.id,
      erros,
      resposta: r.resposta,
      situacao: r.conferencia.situacao,
      consultas: r.observacoes.map(
        (x) => `${x.ferramenta} ${JSON.stringify(x.args)}${x.erro ? ` ERRO ${x.erro}` : ""}`
      ),
      ms: Date.now() - inicio,
      tokens,
    };
  } catch (e) {
    const erro = e instanceof Error ? e.message.slice(0, 200) : String(e);
    return {
      id: c.id,
      erros: [`falha: ${erro}`],
      resposta: "",
      situacao: "erro",
      consultas: [],
      ms: Date.now() - inicio,
      tokens,
    };
  }
}
