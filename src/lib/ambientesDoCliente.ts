/** Ambientes lidos do projeto do cliente e conferidos na proposta (SPEC 210). Proposta, estimativa e projeto usam. */
export interface AmbienteConferido {
  nome: string;
  area: number;
  /** Nulo quando a pessoa digitou o ambiente. */
  arquivo: string | null;
  folha: number | null;
}

export const somarAreas = (lista: Pick<AmbienteConferido, "area">[]) =>
  Math.round(lista.reduce((t, a) => t + a.area, 0) * 100) / 100;

const ehConferido = (a: unknown): a is AmbienteConferido => {
  const o = a as Partial<AmbienteConferido> | null;
  return !!o && typeof o.nome === "string" && typeof o.area === "number";
};

/** O banco devolve jsonb: linha fora do formato é ignorada em vez de quebrar a tela. */
export const lerAmbientes = (json: unknown): AmbienteConferido[] =>
  Array.isArray(json)
    ? json.filter(ehConferido).map((a) => ({ ...a, arquivo: a.arquivo ?? null, folha: a.folha ?? null }))
    : [];
