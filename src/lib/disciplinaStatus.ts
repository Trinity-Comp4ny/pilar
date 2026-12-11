import { STATUS_REGISTRY } from "@/lib/status";

/**
 * Nome de exibição do status de uma disciplina, o mesmo da tela de fluxo (registro central).
 * O banco guarda texto livre ("Não Iniciado", "Em Andamento", "em_andamento"...): o valor
 * gravado não muda, só o que aparece na tela.
 */
export function rotuloStatusDisciplina(status: string | null | undefined): string {
  const { disciplina_fluxo: nomes } = STATUS_REGISTRY;
  const s = (status ?? "").toLowerCase();
  if (!s || /n[ãa]o[ _]iniciad/.test(s)) return nomes.nao_iniciado.label;
  if (s.includes("conclu")) return nomes.concluido.label;
  if (s.includes("andamento")) return nomes.em_andamento.label;
  if (s.includes("pausad")) return nomes.pausado.label;
  if (s.includes("pendente")) return nomes.pendente.label;
  return status as string;
}
