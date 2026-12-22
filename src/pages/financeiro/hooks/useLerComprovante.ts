import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { comprimirFoto } from "@/lib/comprimirFoto";
import { blobParaBase64, lerErro } from "@/lib/registroUpload";

export type ComprovanteLido = {
  valor: number | null;
  data: string | null;
  descricao: string | null;
  /** Fornecedor já cadastrado na empresa. */
  fornecedor_id: string | null;
  /** Nome lido no documento, mesmo sem cadastro. */
  fornecedor_nome: string | null;
  forma_pagamento: string | null;
  pago: boolean;
  nota_fiscal: string | null;
  categoria_id: string | null;
};

const MAX_BYTES = 6 * 1024 * 1024;

async function preparar(file: File): Promise<{ blob: Blob; mime: string }> {
  if (file.type === "application/pdf") return { blob: file, mime: file.type };
  try {
    return { blob: await comprimirFoto(file), mime: "image/jpeg" };
  } catch {
    throw new Error("Não deu para abrir esse arquivo. Envie uma foto ou um PDF.");
  }
}

/** Manda a foto do comprovante para leitura (SPEC 196). Nada é gravado: devolve os campos para conferir. */
export function useLerComprovante() {
  return useMutation({
    mutationFn: async (file: File): Promise<ComprovanteLido> => {
      const { blob, mime } = await preparar(file);
      if (blob.size > MAX_BYTES) throw new Error("Arquivo grande demais. O limite é 6 MB.");
      const { data, error } = await supabase.functions.invoke("comprovante-ler", {
        body: { mime_type: mime, arquivo_base64: await blobParaBase64(blob) },
      });
      if (error) throw new Error((await lerErro(error)).mensagem);
      const lido = (data as { lido: ComprovanteLido | null } | null)?.lido;
      if (!lido) throw new Error("Não parece um comprovante. Tente outra foto ou preencha à mão.");
      return lido;
    },
  });
}
