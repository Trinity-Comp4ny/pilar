/**
 * Perguntas prontas do conector (prompts do MCP, SPEC 214). O cliente mostra como atalho; ao
 * escolher, o modelo recebe o roteiro e usa as ferramentas de leitura. Nenhuma muda dado.
 */
export interface PerguntaPronta {
  name: string;
  title: string;
  description: string;
  arguments?: { name: string; description: string; required: boolean }[];
}

type Definicao = PerguntaPronta & { texto: (args: Record<string, string>) => string };

const REGRAS =
  "Use só números devolvidos pelas ferramentas da Pilar, diga o período de cada um e avise sobre as lacunas, com os nomes. Se uma parte der SEM ACESSO, diga que meu perfil não vê e siga com o resto. Traga os links.";

const PERGUNTAS: Definicao[] = [
  {
    name: "resumo_da_semana",
    title: "Resumo da semana",
    description: "O que entrou, o que saiu, o que vence e o que está atrasado.",
    texto: () =>
      `Faça o resumo da minha semana no escritório, de segunda a domingo: recebido e pago, o que ainda vence, projetos com entrega na semana e o que está atrasado. Comece pelo que preciso resolver primeiro. ${REGRAS}`,
  },
  {
    name: "projetos_em_risco",
    title: "Projetos em risco",
    description: "Projetos atrasados ou perto do prazo, e o que está travando.",
    texto: () =>
      `Quais projetos estão em risco? Considere os atrasados e os que vencem nos próximos 14 dias. Para cada um, diga o prazo, as disciplinas que faltam e as que estão atrasadas. Ordene do mais urgente para o menos. ${REGRAS}`,
  },
  {
    name: "fechamento_do_mes",
    title: "Fechamento do mês",
    description: "Recebido, pago, resultado de caixa e maiores despesas de um mês.",
    arguments: [{ name: "mes", description: "Mês no formato AAAA-MM. Vazio usa o mês passado.", required: false }],
    texto: ({ mes }) =>
      `Faça o fechamento ${mes ? `de ${mes}` : "do mês passado"}: recebido, pago e a diferença, as cinco maiores categorias de despesa, o que ficou em atraso e a comparação com o mês anterior. ${REGRAS}`,
  },
  {
    name: "producao_do_ano",
    title: "Produção do ano",
    description: "Projetos e metros quadrados concluídos no ano, por mês.",
    arguments: [{ name: "ano", description: "Ano com quatro dígitos. Vazio usa o ano atual.", required: false }],
    texto: ({ ano }) =>
      `Quantos projetos e quantos m² concluímos ${ano ? `em ${ano}` : "neste ano"}? Mostre por mês, o maior projeto e a lista de projetos sem área cadastrada. ${REGRAS}`,
  },
];

export const LISTA_DE_PERGUNTAS: PerguntaPronta[] = PERGUNTAS.map(({ texto: _texto, ...p }) => p);

/** Argumento vira parte do texto: só passa mês e ano, nada livre. */
const FORMATO: Record<string, RegExp> = { mes: /^\d{4}-(0[1-9]|1[0-2])$/, ano: /^20\d{2}$/ };

/** Null quando a pergunta não existe; string é o erro do argumento. */
export function montarPergunta(
  nome: unknown,
  bruto: unknown
): { description: string; messages: unknown[] } | string | null {
  const p = PERGUNTAS.find((x) => x.name === nome);
  if (!p) return null;
  const args: Record<string, string> = {};
  for (const a of p.arguments ?? []) {
    const v = (bruto as Record<string, unknown> | undefined)?.[a.name];
    if (v === undefined || v === null || v === "") continue;
    if (typeof v !== "string" || !FORMATO[a.name].test(v)) return `Argumento "${a.name}" inválido. ${a.description}`;
    args[a.name] = v;
  }
  return { description: p.description, messages: [{ role: "user", content: { type: "text", text: p.texto(args) } }] };
}
