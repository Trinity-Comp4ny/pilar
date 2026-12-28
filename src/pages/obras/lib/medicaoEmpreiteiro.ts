/** Conferência da medição do empreiteiro com o diário da obra (SPEC 218). */

export interface MedidoNoDiario {
  item: string;
  unidade: string;
  quantidade: number;
  /** Dia do registro no diário. */
  data: string;
}

export interface MedicaoEmpreiteiro {
  id: string;
  fornecedor_id: string;
  obra_frente_id: string | null;
  servico: string;
  unidade: string;
  medido_ate: string;
  quantidade_cobrada: number;
  valor_unitario: number;
  quantidade_aprovada: number | null;
  quantidade_diario: number | null;
  /** Com despesa, está aprovada. */
  lancamento_id: string | null;
}

const milesimos = (n: number) => Math.round(n * 1000) / 1000;

/** "Reboco  Interno" e "reboco interno", "m²" e "m2" são a mesma coisa. Espelha `_medicao_chave` no banco. */
export function chaveDoServico(servico: string, unidade: string): string {
  const un = unidade.trim().toLowerCase().replace(/²/g, "2").replace(/³/g, "3");
  return `${servico.replace(/\s+/g, " ").trim().toLowerCase()}|${un}`;
}

/** Serviços que o diário já mediu, uma vez cada, com a escrita do primeiro registro. */
export function servicosDoDiario(diario: ReadonlyArray<MedidoNoDiario>): { servico: string; unidade: string }[] {
  const vistos = new Map<string, { servico: string; unidade: string }>();
  for (const m of diario) {
    const chave = chaveDoServico(m.item, m.unidade);
    if (!vistos.has(chave)) vistos.set(chave, { servico: m.item.trim(), unidade: m.unidade.trim() });
  }
  return [...vistos.values()].sort((a, b) => a.servico.localeCompare(b.servico, "pt-BR"));
}

export interface Conferencia {
  /** Medido no diário até a data. */
  medido: number;
  /** Já aprovado em outras medições do mesmo serviço, de qualquer empreiteiro: o diário não diz quem fez. */
  jaAprovado: number;
  /** O que ainda dá para pagar pelo diário. Nunca negativo. */
  saldo: number;
  /** Quanto a cobrança passa do saldo. */
  aMais: number;
}

/** `null` quando o diário não mediu o serviço até a data: não há com o que comparar. */
export function conferirMedicao(
  medicao: Pick<MedicaoEmpreiteiro, "servico" | "unidade" | "medido_ate" | "quantidade_cobrada"> & { id?: string },
  diario: ReadonlyArray<MedidoNoDiario>,
  todas: ReadonlyArray<MedicaoEmpreiteiro>
): Conferencia | null {
  const chave = chaveDoServico(medicao.servico, medicao.unidade);
  const registros = diario.filter((d) => d.data <= medicao.medido_ate && chaveDoServico(d.item, d.unidade) === chave);
  if (registros.length === 0) return null;
  const medido = milesimos(registros.reduce((a, d) => a + Number(d.quantidade), 0));
  const jaAprovado = milesimos(
    todas
      .filter((m) => m.lancamento_id && m.id !== medicao.id && chaveDoServico(m.servico, m.unidade) === chave)
      .reduce((a, m) => a + Number(m.quantidade_aprovada ?? 0), 0)
  );
  const saldo = Math.max(0, milesimos(medido - jaAprovado));
  return { medido, jaAprovado, saldo, aMais: Math.max(0, milesimos(Number(medicao.quantidade_cobrada) - saldo)) };
}

/** Quantidade que a aprovação sugere: o menor entre o cobrado e o diário. Sem saldo, a pessoa decide. */
export function quantidadeSugerida(cobrada: number, conferencia: Conferencia | null): number | null {
  if (!conferencia) return cobrada;
  return conferencia.saldo > 0 ? Math.min(cobrada, conferencia.saldo) : null;
}

/** "62,5" ou "62.5" vira 62.5; vazio ou inválido vira null. */
export function lerQuantidade(texto: string): number | null {
  const limpo = texto.includes(",") ? texto.replace(/\./g, "").replace(",", ".") : texto;
  const n = limpo.trim() === "" ? NaN : Number(limpo);
  return Number.isFinite(n) && n > 0 ? milesimos(n) : null;
}
