import type { Pendencia } from "@/hooks/useAgentePendencias";

type Sugestao = { texto: string; pergunta: string };

const PESO = { critical: 0, high: 1, medium: 2, low: 3 } as const;

/** Tipo de pendência → como perguntar por ela. Vários tipos podem cair na mesma pergunta. */
const GRUPOS: { tipos: string[]; texto: (n: number) => string; pergunta: string }[] = [
  {
    tipos: ["recebimento_atrasado", "cobranca_pronta", "cobranca_ligar"],
    texto: (n) => (n === 1 ? "1 recebimento atrasado" : `${n} recebimentos atrasados`),
    pergunta: "Quais recebimentos estão atrasados e de quem?",
  },
  {
    tipos: ["pagamento_atrasado"],
    texto: (n) => (n === 1 ? "1 conta a pagar vencida" : `${n} contas a pagar vencidas`),
    pergunta: "Quais contas a pagar estão vencidas?",
  },
  {
    tipos: ["projeto_atrasado", "projeto_prazo_proximo"],
    texto: (n) => (n === 1 ? "1 projeto com prazo em risco" : `${n} projetos com prazo em risco`),
    pergunta: "Quais projetos estão atrasados ou perto do prazo?",
  },
  {
    tipos: ["disciplina_atrasada"],
    texto: (n) => (n === 1 ? "1 disciplina atrasada" : `${n} disciplinas atrasadas`),
    pergunta: "Quais disciplinas estão atrasadas e em quais projetos?",
  },
  {
    tipos: ["tarefa_obra_atrasada"],
    texto: (n) => (n === 1 ? "1 tarefa de obra atrasada" : `${n} tarefas de obra atrasadas`),
    pergunta: "Quais tarefas das obras estão atrasadas?",
  },
  {
    tipos: ["marco_a_faturar"],
    texto: (n) => (n === 1 ? "1 marco a faturar" : `${n} marcos a faturar`),
    pergunta: "Quais marcos já posso faturar?",
  },
  {
    tipos: ["lead_previsao_vencida"],
    texto: (n) => (n === 1 ? "1 lead com previsão vencida" : `${n} leads com previsão vencida`),
    pergunta: "Quais leads passaram da previsão de fechamento?",
  },
];

/** Sem pendência suficiente, completa com perguntas que servem a qualquer escritório. */
const GERAIS: Sugestao[] = [
  "Quantos projetos e m² concluímos este ano?",
  "Quais projetos entregam este mês?",
  "Quais propostas estão esperando resposta?",
].map((pergunta) => ({ texto: pergunta, pergunta }));

/** Até três sugestões, a mais grave primeiro e, no empate, a que junta mais itens. */
export function sugestoes(pendencias: Pick<Pendencia, "tipo" | "severidade">[], maximo = 3): Sugestao[] {
  const doEscritorio = GRUPOS.map((g) => {
    const itens = pendencias.filter((p) => g.tipos.includes(p.tipo));
    return { g, n: itens.length, peso: Math.min(...itens.map((p) => PESO[p.severidade] ?? 9), 9) };
  })
    .filter((x) => x.n > 0)
    .sort((a, b) => a.peso - b.peso || b.n - a.n)
    .map(({ g, n }) => ({ texto: g.texto(n), pergunta: g.pergunta }));
  return [...doEscritorio, ...GERAIS].slice(0, maximo);
}
