import { nomeDaFonte, resumoArquivos, RESPOSTAS, textoDoMotivo, type Resposta } from "@/lib/confirmacao";
import { formatCurrency, formatDate } from "@/lib/format";

export type ServicoId =
  | "acompanhamento"
  | "cobranca"
  | "guardiao_margem"
  | "monitorar_arquivos"
  | "confirmacao_tecnica"
  | "lembrete_vencimento";

export type ServicoInfo = {
  nome: string;
  fonte: string;
  frequencia: string;
  entrega: (n: number) => string;
  autonomia: "Automático" | "Com aprovação";
  limite: string;
  /** Onde conferir o que o serviço preparou. */
  destino: { rotulo: string; para: string };
};

const conta = (n: number, um: string, varios: string, nenhum: string) =>
  n === 0 ? nenhum : `${n} ${n === 1 ? um : varios}`;

/** O que cada serviço faz e até onde vai. O banco guarda só ligado, pausado e a última execução. */
export const SERVICOS: Record<ServicoId, ServicoInfo> = {
  acompanhamento: {
    nome: "Acompanhar prazos e contas",
    fonte: "Projetos, obras, financeiro e leads",
    frequencia: "Todo dia, 03h25",
    entrega: (n) => conta(n, "pendência aberta", "pendências abertas", "Nada em aberto"),
    autonomia: "Automático",
    limite: "Só aponta. Não altera nenhum registro.",
    destino: { rotulo: "Ver pendências", para: "/agentes?aba=pendencias" },
  },
  confirmacao_tecnica: {
    nome: "Pedir confirmação técnica",
    fonte: "Prazos e arquivos das disciplinas",
    frequencia: "Dias úteis, 08h",
    entrega: (n) => conta(n, "pedido esperando resposta", "pedidos esperando resposta", "Nenhum pedido aberto"),
    autonomia: "Automático",
    limite: "Um pedido por pessoa por dia. Sem acesso à Pilar, a pergunta vai para o administrador.",
    destino: { rotulo: "Ver disciplinas", para: "/projetos/disciplinas" },
  },
  monitorar_arquivos: {
    nome: "Monitorar arquivos",
    fonte: "Google Drive e Autodesk",
    frequencia: "A cada 6 horas",
    entrega: () => "Mudanças no histórico",
    autonomia: "Automático",
    limite: "Só registra que houve mudança. Não abre nem copia o arquivo.",
    destino: { rotulo: "Ver histórico", para: "/agentes?aba=historico" },
  },
  cobranca: {
    nome: "Preparar cobranças",
    fonte: "Parcelas a receber",
    frequencia: "Todo dia, 03h25",
    entrega: (n) => conta(n, "e-mail em rascunho", "e-mails em rascunho", "Nenhum rascunho"),
    autonomia: "Com aprovação",
    limite: "Cobrar atraso fala com cliente: o envio é sempre seu.",
    destino: { rotulo: "Revisar", para: "/agentes?aba=pendencias" },
  },
  lembrete_vencimento: {
    nome: "Lembrar cliente do vencimento",
    fonte: "Parcelas que vencem em até 3 dias",
    frequencia: "Todo dia, 09h",
    entrega: (n) => conta(n, "lembrete para enviar", "lembretes para enviar", "Nenhum lembrete na fila"),
    autonomia: "Automático",
    limite: "Um e-mail por parcela, antes do vencimento. Cobrar atraso continua com sua aprovação.",
    destino: { rotulo: "Ver pendências", para: "/agentes?aba=pendencias" },
  },
  guardiao_margem: {
    nome: "Guardião de escopo e margem",
    fonte: "Orçamento e despesas do projeto",
    frequencia: "Todo dia, 03h15",
    entrega: (n) => conta(n, "aditivo em rascunho", "aditivos em rascunho", "Nenhum aditivo preparado"),
    autonomia: "Com aprovação",
    limite: "Mexe com contrato: nada vira receita sem você e sem o aceite do cliente.",
    destino: { rotulo: "Revisar", para: "/agentes?aba=pendencias" },
  },
};

export const ORDEM_SERVICOS = Object.keys(SERVICOS) as ServicoId[];

/** Limites que não têm interruptor. */
export const LIMITES = [
  "Não procura cliente nem cria contato por conta própria.",
  "Não conclui disciplina: quem confirma é uma pessoa.",
  "Não move dinheiro nem dá baixa sem aprovação.",
  "Não cobra atraso nem escreve a fornecedor sem aprovação.",
  "Não compra e não escolhe fornecedor.",
];

const texto = (v: unknown) => (typeof v === "string" && v ? v : null);
const numero = (v: unknown) => (typeof v === "number" ? v : null);

const EVENTOS: Record<string, string> = {
  arquivos: "Registrou mudança",
  falha_leitura: "Não conseguiu ler",
  pedido: "Pediu confirmação",
  resposta: "Pessoa respondeu",
  preparada: "Preparou cobrança",
  preparado: "Preparou aditivo",
  enviada: "Cobrança enviada",
  lembrete_enviado: "Lembrete enviado",
  externa: "Cobrada por fora",
  recusada: "Cobrança recusada",
  cancelada: "Cobrança cancelada",
  achada: "Encontrou",
  resolvida: "Resolvida na origem",
};
export const rotuloEvento = (e: string) => EVENTOS[e] ?? e;

/** Evidência da linha do histórico em uma frase, só com fatos gravados. */
export function frasesDaEvidencia(evento: string, e: Record<string, unknown>): string {
  const lista: (string | null)[] = [];
  if (evento === "arquivos") {
    lista.push(resumoArquivos(numero(e.novos), numero(e.alterados)), nomeDaFonte(e.fonte), texto(e.pasta));
  } else if (evento === "falha_leitura") {
    const ok = texto(e.ultima_ok);
    lista.push(nomeDaFonte(e.fonte), texto(e.pasta), ok ? `última leitura boa em ${formatDate(ok)}` : "nunca foi lida");
  } else if (evento === "pedido") {
    lista.push(texto(e.pedido_a) && `a ${e.pedido_a}`, textoDoMotivo(texto(e.motivo)));
  } else if (evento === "resposta") {
    const previsao = texto(e.previsao);
    lista.push(
      RESPOSTAS[e.resposta as Resposta] ?? null,
      previsao && `previsão ${formatDate(previsao)}`,
      texto(e.observacao)
    );
  } else {
    const valor = numero(e.valor);
    const vencimento = texto(e.vencimento);
    lista.push(
      texto(e.projeto),
      valor === null ? null : formatCurrency(valor),
      vencimento && `vencimento ${formatDate(vencimento)}`,
      texto(e.detalhe)
    );
  }
  return lista.filter(Boolean).join(" · ");
}
