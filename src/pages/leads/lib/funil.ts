// Relatório do funil (Relatórios > Comercial): leads que chegaram no período, por etapa, origem ou motivo de perda.

export interface LeadDoFunil {
  status: string | null;
  etapa_id: string | null;
  origem: string | null;
  motivo_perda: string | null;
  valor_estimado: number | null;
}

export type AgruparFunil = "etapa" | "origem" | "motivo";

export interface LinhaFunil {
  chave: string;
  rotulo: string;
  leads: number;
  ganhos: number;
  perdidos: number;
  valor: number;
}

type Etapa = { id: string; nome: string; ordem: number };

/** Ganhos sobre os que já tiveram desfecho. Lead ainda em aberto não conta contra. */
export const conversao = ({ ganhos, perdidos }: Pick<LinhaFunil, "ganhos" | "perdidos">): number | null =>
  ganhos + perdidos ? Math.round((ganhos / (ganhos + perdidos)) * 100) : null;

const somar = (leads: LeadDoFunil[]) => ({
  leads: leads.length,
  ganhos: leads.filter((l) => l.status === "Ganho").length,
  perdidos: leads.filter((l) => l.status === "Perdido").length,
  valor: leads.reduce((s, l) => s + Number(l.valor_estimado ?? 0), 0),
});

export function montarFunil(leads: LeadDoFunil[], por: AgruparFunil, etapas: Etapa[]) {
  const etapaPorId = new Map(etapas.map((e) => [e.id, e]));
  const rotuloDe = (l: LeadDoFunil): string => {
    if (por === "etapa") return (l.etapa_id && etapaPorId.get(l.etapa_id)?.nome) || l.status || "Sem etapa";
    if (por === "origem") return l.origem?.trim() || "Sem origem";
    return l.motivo_perda?.trim() || "Sem motivo informado";
  };
  const grupos = new Map<string, { rotulo: string; itens: LeadDoFunil[] }>();
  for (const l of por === "motivo" ? leads.filter((x) => x.status === "Perdido") : leads) {
    const rotulo = rotuloDe(l);
    // "Preço" e "preço" são o mesmo motivo.
    const chave = rotulo.toLocaleLowerCase("pt-BR");
    const grupo = grupos.get(chave) ?? { rotulo, itens: [] };
    grupo.itens.push(l);
    grupos.set(chave, grupo);
  }
  const linhas: LinhaFunil[] = [...grupos].map(([chave, g]) => ({ chave, rotulo: g.rotulo, ...somar(g.itens) }));
  if (por === "etapa") {
    const ordem = new Map(etapas.map((e) => [e.nome.toLocaleLowerCase("pt-BR"), e.ordem]));
    linhas.sort((a, b) => (ordem.get(a.chave) ?? Infinity) - (ordem.get(b.chave) ?? Infinity));
  } else {
    linhas.sort((a, b) => b.leads - a.leads || a.rotulo.localeCompare(b.rotulo, "pt-BR"));
  }
  return { linhas, total: somar(leads) };
}
