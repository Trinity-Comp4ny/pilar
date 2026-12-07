// SPEC 176: formato da estimativa por escopo guardada em `estimativas_obra.ficha`.
import { z } from "zod";
import { REGIMES, UFS } from "@/schemas/estimativaObra";

export const ORIGENS_DA_QUANTIDADE = ["projeto", "informada", "calculada", "premissa", "a_definir"] as const;

export const linhaDeEscopoSchema = z.object({
  id: z.string().min(1),
  etapa: z.string().min(1).max(80),
  descricao: z.string().min(1).max(600),
  unidade: z.string().min(1).max(20),
  codigo: z.number().int().positive().optional(),
  quantidade: z.number().nonnegative().nullable(),
  origem: z.enum(ORIGENS_DA_QUANTIDADE),
  base: z.string().max(300).optional(),
  confirmada: z.boolean().optional(),
  precoSinapi: z.number().positive().nullable(),
  precoInformado: z.number().positive().nullable().optional(),
  mesBase: z.string().optional(),
});

export const fichaEscopoSchema = z.object({
  modo: z.literal("escopo"),
  uf: z.enum(UFS),
  regime: z.enum(REGIMES),
  descricao: z.string().max(8000),
  bdiPct: z.number().min(0).max(200).nullable(),
  linhas: z.array(linhaDeEscopoSchema).max(500),
});

export type LinhaSalva = z.infer<typeof linhaDeEscopoSchema>;
export type FichaEscopo = z.infer<typeof fichaEscopoSchema>;

export function lerFichaDeEscopo(bruto: unknown): FichaEscopo | null {
  const lida = fichaEscopoSchema.safeParse(bruto);
  return lida.success ? lida.data : null;
}
