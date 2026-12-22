import { formatCurrency } from "@/lib/format";
import type { Feature } from "@/lib/permissions";
import type { PainelGestao } from "@/pages/inicio/hooks/usePainelGestao";

export type Indicador = {
  id: string;
  rotulo: string;
  valor: string;
  /** Comparação com o mês anterior, ou o que o número inclui. */
  nota: string | null;
  tom?: "bom" | "ruim";
  para: string;
  /** Módulo que a pessoa precisa ver para o número aparecer. */
  modulo: Feature;
};

const mesDe = (iso: string) => iso.slice(0, 7);
const mesAtual = (hoje: Date) => `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
const mesAnterior = (hoje: Date) => mesAtual(new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1));

const sinal = (n: number) => (n > 0 ? `+${n}` : `${n}`);
const tomDe = (n: number) => (n > 0 ? ("bom" as const) : n < 0 ? ("ruim" as const) : undefined);

/**
 * Os números que abrem o Início. Só o que o banco já calcula, comparado com o mês anterior quando
 * os dois meses têm dado. Mês sem dado não vira "+100%": fica sem comparação.
 */
export function indicadoresDoMes(d: PainelGestao, hoje = new Date()): Indicador[] {
  const atual = mesAtual(hoje);
  const anterior = mesAnterior(hoje);
  const lista: Indicador[] = [];

  if (d.financeiro) {
    const recebido = d.financeiro.mes.recebido;
    const antes = d.financeiro.faturamento.find((f) => mesDe(f.mes) === anterior)?.faturado ?? 0;
    lista.push({
      id: "recebido",
      rotulo: "Recebido no mês",
      valor: formatCurrency(recebido, { decimals: 0 }),
      // Mês em curso contra mês fechado não vira porcentagem: no dia 5 tudo pareceria queda.
      nota: antes > 0 ? `${formatCurrency(antes, { decimals: 0 })} no mês passado` : null,
      para: "/gestao/financeiro",
      modulo: "financeiro",
    });
  }

  const decididas = (mes: string) => {
    const m = d.gestao.conversaoMensal.find((c) => mesDe(c.mes) === mes);
    return m ? { ganhas: m.ganhas, total: m.ganhas + m.perdidas } : { ganhas: 0, total: 0 };
  };
  const propostas = decididas(atual);
  const propostasAntes = decididas(anterior);
  lista.push({
    id: "propostas",
    rotulo: "Propostas ganhas",
    valor: propostas.total > 0 ? `${propostas.ganhas} de ${propostas.total}` : "0",
    nota: propostasAntes.total > 0 ? `${propostasAntes.ganhas} de ${propostasAntes.total} no mês passado` : null,
    para: "/propostas",
    modulo: "propostas",
  });

  const pontualidade = (mes: string) => d.projetos.pontualidadeMensal.find((p) => mesDe(p.mes) === mes)?.pct ?? null;
  const noPrazo = pontualidade(atual);
  const noPrazoAntes = pontualidade(anterior);
  const pontos = noPrazo !== null && noPrazoAntes !== null ? Math.round(noPrazo - noPrazoAntes) : null;
  lista.push({
    id: "prazo",
    rotulo: "Entregas no prazo",
    valor: noPrazo === null ? "Sem entrega" : `${Math.round(noPrazo)}%`,
    nota: pontos === null ? null : `${sinal(pontos)} ${Math.abs(pontos) === 1 ? "ponto" : "pontos"} no mês`,
    tom: pontos === null ? undefined : tomDe(pontos),
    para: "/projetos/disciplinas",
    modulo: "projetos",
  });

  const { ativos, atrasados } = d.projetos.totais;
  lista.push({
    id: "projetos",
    rotulo: "Projetos ativos",
    valor: String(ativos),
    nota: atrasados > 0 ? `${atrasados} com prazo vencido` : "Nenhum com prazo vencido",
    tom: atrasados > 0 ? "ruim" : undefined,
    para: "/projetos",
    modulo: "projetos",
  });

  const { emAndamento, atrasadas } = d.obras.totais;
  lista.push({
    id: "obras",
    rotulo: "Obras em andamento",
    valor: String(emAndamento),
    nota: atrasadas > 0 ? `${atrasadas} com prazo vencido` : null,
    tom: atrasadas > 0 ? "ruim" : undefined,
    para: "/obras",
    modulo: "obras",
  });
  return lista;
}
