import { formatDate } from "@/lib/format";
import { normalizar } from "@/lib/ajudaBusca";

/** Regras da conciliação (SPEC 178). O banco acha os candidatos; aqui se decide se o par é claro. */

export type TipoAlvo = "receita" | "despesa" | "transferencia";

export type Candidato = {
  tipo: TipoAlvo;
  id: string;
  descricao: string;
  data: string;
  em_aberto: boolean;
  /** Dias entre a data do lançamento e a do banco. */
  distancia: number;
  projeto: string | null;
  contraparte: string | null;
};

export type Movimento = {
  id: string;
  data: string;
  descricao: string;
  /** Positivo entrou, negativo saiu. */
  valor: number;
  situacao: "aberta" | "conciliada" | "ignorada";
  motivo: string | null;
  criou_alvo: boolean;
  decidido_em: string | null;
  decidido_por: string | null;
  alvo: { tipo: TipoAlvo; id: string; descricao: string; projeto: string | null; excluido: boolean } | null;
  candidatos: Candidato[];
};

export type Situacao = "pronta" | "escolher" | "sem_par" | "conciliada" | "ignorada";
export type LinhaConciliacao = Movimento & { estado: Situacao; par: Candidato | null };

/** Até aqui a data conta como "a mesma": boleto pago no fim de semana cai no dia útil seguinte. */
const DIAS_PERTO = 5;

const chaveDe = (c: Candidato) => `${c.tipo}:${c.id}`;

/**
 * Par claro é um só: ou não há outro de mesmo valor, ou só um tem a data colada. Valores iguais em
 * dúvida pedem escolha. O mesmo lançamento apontado por duas movimentações também: ele só cabe em uma.
 */
export function classificar(movimentos: Movimento[]): LinhaConciliacao[] {
  const linhas = movimentos.map((m): LinhaConciliacao => {
    if (m.situacao !== "aberta") return { ...m, estado: m.situacao, par: null };
    if (m.candidatos.length === 0) return { ...m, estado: "sem_par", par: null };
    const perto = m.candidatos.filter((c) => c.distancia <= DIAS_PERTO);
    const par = m.candidatos.length === 1 ? m.candidatos[0] : perto.length === 1 ? perto[0] : null;
    return { ...m, estado: par ? "pronta" : "escolher", par };
  });
  const usos = new Map<string, number>();
  for (const l of linhas) if (l.par) usos.set(chaveDe(l.par), (usos.get(chaveDe(l.par)) ?? 0) + 1);
  return linhas.map((l) =>
    l.par && (usos.get(chaveDe(l.par)) ?? 0) > 1 ? { ...l, estado: "escolher" as const, par: null } : l
  );
}

export type Contagem = Record<Situacao, number>;

export function contar(linhas: LinhaConciliacao[]): Contagem {
  const c: Contagem = { pronta: 0, escolher: 0, sem_par: 0, conciliada: 0, ignorada: 0 };
  for (const l of linhas) c[l.estado] += 1;
  return c;
}

/** Totais do lote: o que entra e o que sai, sem misturar os dois. */
export function totaisDoLote(linhas: LinhaConciliacao[]) {
  const soma = (f: (v: number) => boolean) =>
    linhas.reduce((s, l) => (f(l.valor) ? s + Math.round(Math.abs(l.valor) * 100) : s), 0) / 100;
  return { entra: soma((v) => v > 0), sai: soma((v) => v < 0) };
}

/** Por que este lançamento é candidato, em uma frase. */
export function motivoDoPar(c: Candidato, dataNoBanco: string): string {
  const data = formatDate(c.data);
  const partes = [
    c.tipo === "transferencia"
      ? `feita em ${data}`
      : c.em_aberto
        ? `${c.data < dataNoBanco ? "venceu" : "vence"} em ${data}`
        : `já baixada em ${data}`,
  ];
  if (c.projeto) partes.unshift(c.projeto);
  if (c.contraparte) partes.unshift(c.contraparte);
  return partes.join(" · ");
}

const REGRAS: [RegExp, string, string][] = [
  [/\b(tarifa|tar |cesta|manut.*conta|anuidade)/, "Tarifa bancária", "tarifa"],
  [/\b(iof|imposto|darf|das |simples nacional|inss|fgts|iss )/, "Imposto", "impost"],
  [/\b(juros|encargo|mora)/, "Juros", "juro"],
  [/\b(rendimento|rend |aplica|resgate)/, "Rendimento", "rendiment"],
];

/** Descrição e categoria de partida para o lançamento novo. Regra simples; a pessoa confere. */
export function sugestaoDeLancamento<C extends { id: string; nome: string; tipo: string | null }>(
  m: Pick<Movimento, "descricao" | "valor">,
  categorias: C[]
): { descricao: string; categoriaId: string | null } {
  const texto = `${normalizar(m.descricao)} `;
  const regra = REGRAS.find(([re]) => re.test(texto));
  const tipo = m.valor > 0 ? "receita" : "despesa";
  const categoria = regra
    ? categorias.find((c) => (!c.tipo || c.tipo.toLowerCase() === tipo) && normalizar(c.nome).includes(regra[2]))
    : undefined;
  return { descricao: regra?.[1] ?? m.descricao, categoriaId: categoria?.id ?? null };
}
