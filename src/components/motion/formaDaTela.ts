import type { FormaEsqueleto } from "./Esqueleto";

const UUID = /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{22}/i;

// Do mais específico para o mais geral: vale o primeiro prefixo que casar.
const FORMAS: Array<[prefixo: string, forma: FormaEsqueleto]> = [
  ["/inicio", "painel"],
  ["/gestao/leads", "quadro"],
  ["/gestao/tarefas", "lista"],
  ["/gestao/financeiro", "painel"],
  ["/gestao/metas", "painel"],
  ["/gestao", "tabela"],
  ["/projetos/fluxos", "cards"],
  ["/projetos/disciplinas", "lista"],
  ["/projetos", "quadro"],
  ["/obras/estimativas", "tabela"],
  ["/obras", "cards"],
  ["/ultra-admin", "painel"],
];

/** Que esqueleto mostrar enquanto o código da página ainda está baixando. */
export function formaDaTela(pathname: string): FormaEsqueleto {
  if (UUID.test(pathname)) return "detalhe";
  return FORMAS.find(([p]) => pathname === p || pathname.startsWith(`${p}/`))?.[1] ?? "lista";
}

/**
 * Identidade da tela para o `Suspense` do Layout. Tela nova monta um limite novo e mostra
 * o esqueleto no clique; sem isso o React segura a tela antiga até o código baixar e o
 * clique parece não ter funcionado. Aba e item do mesmo módulo mantêm a chave: remontar
 * apagaria filtro e rascunho em andamento.
 */
export function chaveDaTela(pathname: string): string {
  const [, modulo = "", tela = ""] = pathname.split("/");
  return modulo === "gestao" ? `gestao/${tela}` : modulo;
}
