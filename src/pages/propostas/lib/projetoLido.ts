import type { AmbienteEscrito, FolhaLida, Lugar } from "./lerPranchas";

/** O que fica gravado na proposta: só o que a pessoa conferiu. */
export interface AmbienteConferido {
  nome: string;
  area: number;
  /** Nulo quando a pessoa digitou o ambiente. */
  arquivo: string | null;
  folha: number | null;
}

export interface AmbienteNaRevisao {
  id: string;
  nome: string;
  area: number | null;
  entra: boolean;
  arquivo: string | null;
  folha: number | null;
  lugar: Lugar | null;
  aviso: string | null;
}

export interface FolhaDoArquivo extends FolhaLida {
  arquivo: string;
  folha: number;
}

const chave = (a: Pick<AmbienteEscrito, "nome" | "area">) =>
  `${a.nome
    .normalize("NFD")
    .replace(/\p{M}|[^\p{L}\d]/gu, "")
    .toLowerCase()}|${Math.round(a.area * 10)}`;

/**
 * A mesma sala costuma estar na planta, no layout e no quadro de áreas. A repetida aparece desmarcada, com o motivo:
 * dois quartos iguais existem, e quem sabe é a pessoa.
 */
export function paraRevisao(folhas: FolhaDoArquivo[]): AmbienteNaRevisao[] {
  const vistas = new Map<string, { arquivo: string; folha: number }>();
  return folhas.flatMap((f) =>
    f.ambientes.map((a, i) => {
      const k = chave(a);
      const antes = vistas.get(k);
      if (!antes) vistas.set(k, f);
      const onde = antes && (antes.arquivo === f.arquivo ? `folha ${antes.folha}` : antes.arquivo);
      return {
        id: `${f.arquivo}|${f.folha}|${i}`,
        nome: a.nome,
        area: a.area,
        entra: !antes && !a.externo,
        arquivo: f.arquivo,
        folha: f.folha,
        lugar: a.lugar,
        aviso: antes
          ? `Igual a outro (${onde}). Marque se for outro ambiente.`
          : a.externo
            ? "Área externa. Marque se entra no preço."
            : null,
      };
    })
  );
}

export const paraRever = (gravados: AmbienteConferido[]): AmbienteNaRevisao[] =>
  gravados.map((a, i) => ({ ...a, id: `gravado|${i}`, entra: true, lugar: null, aviso: null }));

const valido = (a: AmbienteNaRevisao): a is AmbienteNaRevisao & { area: number } =>
  a.entra && !!a.nome.trim() && a.area !== null && a.area > 0;

export const conferidos = (lista: AmbienteNaRevisao[]): AmbienteConferido[] =>
  lista.filter(valido).map(({ nome, area, arquivo, folha }) => ({ nome: nome.trim(), area, arquivo, folha }));

/** Marcado sem nome ou sem área: a pessoa precisa completar ou desmarcar. */
export const faltaCompletar = (lista: AmbienteNaRevisao[]) => lista.filter((a) => a.entra && !valido(a)).length;

export const somar = (lista: Pick<AmbienteConferido, "area">[]) =>
  Math.round(lista.reduce((t, a) => t + a.area, 0) * 100) / 100;

export const construidaEscrita = (folhas: FolhaDoArquivo[]): number | null => {
  const achadas = folhas.flatMap((f) => (f.construida === null ? [] : [f.construida]));
  return achadas.length ? Math.max(...achadas) : null;
};

const ehConferido = (a: unknown): a is AmbienteConferido => {
  const o = a as Partial<AmbienteConferido> | null;
  return !!o && typeof o.nome === "string" && typeof o.area === "number";
};
/** O banco devolve jsonb: linha fora do formato é ignorada em vez de quebrar a proposta. */
export const lerGravado = (json: unknown): AmbienteConferido[] =>
  Array.isArray(json)
    ? json.filter(ehConferido).map((a) => ({ ...a, arquivo: a.arquivo ?? null, folha: a.folha ?? null }))
    : [];
