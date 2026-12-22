import { textoObrigatorio, uuidObrigatorio, validar, z } from "../_shared/schemas.ts";
import { sanitizeFilename, validateMagicBytes } from "../upload-portal-entrega/arquivo.ts";

/** Regras puras do comprovante que o cliente manda pelo portal (SPEC 203). */

/** Mesmo teto e mesmos tipos do bucket comprovantes-pagamento. */
export const MAX_BYTES = 10 * 1024 * 1024;
const EXTENSAO: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const entradaSchema = z.object({
  session_token: textoObrigatorio("session_token obrigatório"),
  receita_id: uuidObrigatorio("Parcela inválida"),
  data_pagamento: z
    .string({ required_error: "Informe a data do pagamento", invalid_type_error: "Informe a data do pagamento" })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data do pagamento")
    .refine((v) => {
      const d = new Date(`${v}T00:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
    }, "Informe a data do pagamento"),
  observacao: z.string().trim().max(500, "Observação com até 500 caracteres").optional(),
});

/** Só os campos de texto do formulário: o arquivo passa por `conferirComprovante`. */
export function lerEntrada(form: FormData | null) {
  const campos = ["session_token", "receita_id", "data_pagamento", "observacao"];
  return validar(entradaSchema, form && Object.fromEntries(campos.map((c) => [c, form.get(c) ?? undefined])));
}

type Conferido = { ok: true; extensao: string; nome: string } | { ok: false; status: number; error: string };

export function conferirComprovante(arquivo: { name: string; type: string; size: number }, bytes: Uint8Array): Conferido {
  if (arquivo.size === 0) return { ok: false, status: 400, error: "O arquivo está vazio" };
  if (arquivo.size > MAX_BYTES) return { ok: false, status: 413, error: "O comprovante pode ter até 10 MB" };
  const extensao = EXTENSAO[arquivo.type];
  if (!extensao || !validateMagicBytes(bytes, arquivo.type)) {
    return { ok: false, status: 400, error: "Envie o comprovante em PDF ou imagem (JPG, PNG)" };
  }
  return { ok: true, extensao, nome: sanitizeFilename(arquivo.name) || `comprovante.${extensao}` };
}
