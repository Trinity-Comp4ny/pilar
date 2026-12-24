import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** O que faltou na conta e a pessoa pode preencher na conversa (vem da função ai-chat, SPEC 214). */
export type Completar = {
  fonte: string;
  campo: string;
  rotulo: string;
  quantidade: number;
  registros: { id: string; nome: string }[];
};

type Alvo = { tabela: string; coluna: string; tipo: "numero" | "dinheiro" | "data"; unidade?: string };

/** Só o que está aqui é gravável. Espelha `completavel` em supabase/functions/_shared/consulta-dados/catalogo.ts. */
const ALVOS: Record<string, Alvo> = {
  "projetos.area_m2": { tabela: "projetos", coluna: "area_m2", tipo: "numero", unidade: "m²" },
  "projetos.valor_contrato": { tabela: "projetos", coluna: "valor_contrato", tipo: "dinheiro" },
  "projetos.data_inicio": { tabela: "projetos", coluna: "data_inicio", tipo: "data" },
  "projetos.previsao_entrega": { tabela: "projetos", coluna: "data_previsao", tipo: "data" },
  "projetos.data_conclusao": { tabela: "projetos", coluna: "data_final", tipo: "data" },
  "disciplinas.horas_estimadas": {
    tabela: "projeto_disciplinas",
    coluna: "horas_estimadas",
    tipo: "numero",
    unidade: "h",
  },
  "propostas.area_m2": { tabela: "propostas", coluna: "area_m2", tipo: "numero", unidade: "m²" },
};

export const alvoDe = (c: Completar): Alvo | undefined => ALVOS[`${c.fonte}.${c.campo}`];

const NOMES: Record<string, [string, string]> = {
  projetos: ["projeto", "projetos"],
  disciplinas: ["disciplina", "disciplinas"],
  propostas: ["proposta", "propostas"],
};

export function contarRegistros(fonte: string, n: number): string {
  const [um, varios] = NOMES[fonte] ?? ["registro", "registros"];
  return `${n} ${n === 1 ? um : varios}`;
}

/** "1.234,5" ou "1234.5" viram número; vazio, zero, negativo ou texto viram null. */
export function lerNumero(texto: string): number | null {
  const t = texto.trim();
  if (!/^\d[\d.,]*$/.test(t)) return null;
  // Com vírgula, o ponto é milhar. Sem vírgula, "1.234" também é milhar e "12.5" é decimal.
  const limpo = t.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t;
  const n = Number(limpo);
  return Number.isFinite(n) && n > 0 ? n : null;
}

type Resultado = { id: string; ok: boolean };

/**
 * Grava só onde o campo continua vazio (outra pessoa pode ter preenchido nesse meio tempo), pelo
 * mesmo caminho das telas, sob RLS. Uma linha que falha não impede as outras.
 */
export async function preencher(
  c: Completar,
  valores: Record<string, string | number>,
  cache: QueryClient
): Promise<Resultado[]> {
  const alvo = alvoDe(c);
  if (!alvo) throw new Error("Este dado não pode ser preenchido por aqui");
  const resultados = await Promise.all(
    Object.entries(valores).map(async ([id, valor]): Promise<Resultado> => {
      const base = supabase
        .from(alvo.tabela as "projetos")
        .update({ [alvo.coluna]: valor } as never)
        .eq("id", id);
      const soVazio =
        alvo.tipo === "data"
          ? base.is(alvo.coluna as "data_final", null)
          : base.or(`${alvo.coluna}.is.null,${alvo.coluna}.eq.0`);
      const { data, error } = await soVazio.select("id");
      return { id, ok: !error && (data?.length ?? 0) > 0 };
    })
  );
  if (resultados.some((r) => r.ok)) await cache.invalidateQueries();
  return resultados;
}

/** Tira do que falta os registros que acabaram de ser preenchidos. */
export function semPreenchidos(itens: Completar[] | undefined, item: Completar, ids: string[]): Completar[] {
  return (itens ?? []).map((c) =>
    c.fonte === item.fonte && c.campo === item.campo
      ? { ...c, quantidade: c.quantidade - ids.length, registros: c.registros.filter((r) => !ids.includes(r.id)) }
      : c
  );
}
