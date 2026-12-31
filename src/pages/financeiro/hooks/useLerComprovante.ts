import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { documentoParaIa } from "@/lib/documentoParaIa";
import { lerErro } from "@/lib/registroUpload";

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

/** O arquivo abriu, mas não é um gasto: quem chama pode oferecer outro caminho. */
export class NaoEComprovante extends Error {}

/** Manda a foto do comprovante para leitura (SPEC 196). Nada é gravado: devolve os campos para conferir. */
export function useLerComprovante() {
  return useMutation({
    mutationFn: async (file: File): Promise<ComprovanteLido> => {
      const { data, error } = await supabase.functions.invoke("comprovante-ler", {
        body: await documentoParaIa(file),
      });
      if (error) throw new Error((await lerErro(error)).mensagem);
      const lido = (data as { lido: ComprovanteLido | null } | null)?.lido;
      if (!lido) throw new NaoEComprovante("Não parece um comprovante. Tente outra foto ou preencha à mão.");
      return lido;
    },
  });
}
