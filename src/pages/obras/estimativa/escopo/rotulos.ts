import type { MotivoForaDaSoma } from "@/pages/obras/estimativa/escopo/motor";
import type { LinhaSalva } from "@/schemas/estimativaEscopo";

export const ROTULO_DA_ORIGEM: Record<LinhaSalva["origem"], string> = {
  informada: "Informada",
  calculada: "Calculada",
  projeto: "Do projeto",
  premissa: "Premissa",
  a_definir: "A definir",
};

export const ROTULO_DO_MOTIVO: Record<MotivoForaDaSoma, string> = {
  sem_quantidade: "sem quantidade",
  sem_preco: "sem preço",
  premissa_sem_base: "premissa sem base",
};
