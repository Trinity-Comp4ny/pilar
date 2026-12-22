import { formatDateLocal } from "@/lib/businessDays";

export type FaseDaObra = { nome: string; ordem: number; data_inicio: string | null; data_fim: string | null };
export type UltimoRegistro = { em: string; rotulo: string };

/** Fase de hoje pelo cronograma; entre uma e outra, a próxima; depois da última, a última. Sem datas, nada. */
export function faseAtual(fases: FaseDaObra[], hoje: Date = new Date()): string | null {
  const dia = formatDateLocal(hoje);
  const comData = fases
    .filter((f): f is FaseDaObra & { data_inicio: string; data_fim: string } => !!f.data_inicio && !!f.data_fim)
    .sort((a, b) => a.data_inicio.localeCompare(b.data_inicio) || a.ordem - b.ordem);
  return (comData.find((f) => f.data_fim >= dia) ?? comData.at(-1))?.nome ?? null;
}

const ROTULO_TIPO: Record<string, string> = { audio: "áudio", foto: "foto", texto: "anotação", misto: "registro" };

export function ultimoRegistro(
  rdo: { created_at: string } | undefined,
  registro: { criado_em: string; tipo: string; fotos: string[] | null } | undefined
): UltimoRegistro | null {
  if (registro && (!rdo || registro.criado_em >= rdo.created_at)) {
    const fotos = registro.fotos?.length ?? 0;
    return {
      em: registro.criado_em,
      rotulo: fotos > 0 ? `${fotos} ${fotos === 1 ? "foto" : "fotos"}` : (ROTULO_TIPO[registro.tipo] ?? "registro"),
    };
  }
  return rdo ? { em: rdo.created_at, rotulo: "diário" } : null;
}

/** Gasto comparado ao ritmo da obra, em uma frase. Sem orçado não há o que comparar. */
export function fraseDoCusto(leitura: { desvioPontos: number; semaforo: string } | null): string {
  if (!leitura) return "Sem orçado";
  if (leitura.semaforo === "verde") return "No ritmo";
  return leitura.desvioPontos > 0 ? `${leitura.desvioPontos} pontos acima do avanço` : "Acima do orçado";
}
