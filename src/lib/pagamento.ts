import { formatValorToInput, parseCurrencyString } from "@/lib/currencyUtils";

/** Contas do pagamento parcial (SPEC 204). Tudo em centavos: 0,1 + 0,2 não pode virar 0,30000000000000004. */
const cent = (v: number) => Math.round(v * 100);

export type ValoresPagamento = { valor: string; juros: string; multa: string; desconto: string };

export const valoresIniciais = (saldo: number): ValoresPagamento => ({
  valor: formatValorToInput(saldo),
  juros: "",
  multa: "",
  desconto: "",
});

export type ContaDoPagamento = {
  principal: number;
  juros: number;
  multa: number;
  desconto: number;
  /** O que sai ou entra na conta do banco. */
  movido: number;
  /** O que continua em aberto depois deste pagamento. */
  resta: number;
  erro: string | null;
};

export function calcularPagamento(saldo: number, v: ValoresPagamento): ContaDoPagamento {
  const [principal, juros, multa, desconto] = [v.valor, v.juros, v.multa, v.desconto].map((t) =>
    t ? cent(parseCurrencyString(t)) : 0
  );
  const movido = principal + juros + multa - desconto;
  const resta = cent(saldo) - principal;
  const erro =
    principal <= 0
      ? "Informe o valor."
      : resta < 0
        ? "O valor é maior do que falta. A diferença entra em juros ou multa."
        : movido <= 0
          ? "O desconto não pode cobrir o valor todo."
          : null;
  return {
    principal: principal / 100,
    juros: juros / 100,
    multa: multa / 100,
    desconto: desconto / 100,
    movido: movido / 100,
    resta: resta / 100,
    erro,
  };
}

export type LancamentoDaMovimentacao = {
  id: string;
  descricao: string;
  valor: number;
  /** Venda no cartão: o banco mostra `valor` menos isto (SPEC 212). */
  taxa?: number;
  data: string | null;
  em_aberto: boolean;
  projeto: string | null;
  contraparte: string | null;
};

export type ItemConciliado = { alvo: string; principal: number; juros: number; desconto: number };
export type SobraDaDivida = "aberto" | "desconto";

export type Distribuicao = {
  soma: number;
  /** Positivo: os escolhidos somam mais que o banco. Negativo: falta para chegar ao valor do banco. */
  diferenca: number;
  /** Lançamento que absorve a diferença: o em aberto que vence por último. Com taxa de cartão não serve: o valor é fechado. */
  ajuste: LancamentoDaMovimentacao | null;
  /** null quando os escolhidos ainda não explicam o valor do banco. */
  itens: ItemConciliado[] | null;
};

/** O que o lançamento representa no extrato do banco. */
export const valorNoBanco = (l: Pick<LancamentoDaMovimentacao, "valor" | "taxa">) =>
  (cent(l.valor) - cent(l.taxa ?? 0)) / 100;

/** Juros acima disto são sinal de lançamento faltando, não de atraso. */
const JUROS_MAXIMO = 0.2;

/** Reparte uma movimentação do banco entre os lançamentos escolhidos. */
export function distribuir(
  valorDoBanco: number,
  escolhidos: LancamentoDaMovimentacao[],
  sobra: SobraDaDivida
): Distribuicao {
  const soma = escolhidos.reduce((s, l) => s + cent(valorNoBanco(l)), 0);
  const diferenca = soma - cent(Math.abs(valorDoBanco));
  const ajuste = escolhidos
    .filter((l) => l.em_aberto && !l.taxa)
    .reduce<LancamentoDaMovimentacao | null>((u, l) => (!u || (l.data ?? "") >= (u.data ?? "") ? l : u), null);
  const base = { soma: soma / 100, diferenca: diferenca / 100, ajuste };
  const cabe =
    escolhidos.length > 0 &&
    (diferenca === 0 ||
      (ajuste !== null && (diferenca > 0 ? diferenca < cent(ajuste.valor) : -diferenca <= soma * JUROS_MAXIMO)));
  if (!cabe) return { ...base, itens: null };
  return {
    ...base,
    itens: escolhidos.map((l) => {
      const item = { alvo: l.id, principal: l.valor, juros: 0, desconto: 0 };
      if (diferenca === 0 || l !== ajuste) return item;
      if (diferenca < 0) return { ...item, juros: -diferenca / 100 };
      return sobra === "desconto"
        ? { ...item, desconto: diferenca / 100 }
        : { ...item, principal: (cent(l.valor) - diferenca) / 100 };
    }),
  };
}

/** "Com R$ 20,00 de juros e R$ 10,00 de desconto." Vazio quando se pagou exatamente o que se devia. */
export function frasesDoAjuste(
  l: { juros?: number | null; multa?: number | null; desconto?: number | null },
  dinheiro: (v: number) => string
): string | null {
  const partes = (["juros", "multa", "desconto"] as const)
    .filter((c) => (l[c] ?? 0) > 0)
    .map((c) => `${dinheiro(l[c]!)} de ${c}`);
  if (partes.length === 0) return null;
  return `Com ${partes.length > 1 ? `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}` : partes[0]}.`;
}

/** Já entrou ou saiu da conta: recebido, pago ou, na transferência, concluída. */
export const isPaidStatus = (l: { tipo: string; status: string }) =>
  (l.tipo === "receita" && (l.status === "Recebido" || l.status === "Recebida")) ||
  (l.tipo === "despesa" && l.status === "Pago") ||
  (l.tipo === "transferencia" && l.status === "Concluída");
