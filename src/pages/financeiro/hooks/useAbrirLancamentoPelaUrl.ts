import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Lancamento } from "./useLancamentosUnified";

/** Param de URL que abre o painel de um lançamento (link direto para a parcela). */
export const PARAM_LANCAMENTO = "lancamento";

/** Link direto para o detalhe de um lançamento na aba Lançamentos. */
export const linkDoLancamento = (id: string) =>
  `/gestao/financeiro?tab=lancamentos&${PARAM_LANCAMENTO}=${encodeURIComponent(id)}`;

/**
 * Abre o painel do lançamento quando a URL traz `?lancamento=<id>` e tira o param com
 * `replace`, para voltar ou recarregar não reabrir. Busca pelo id, então funciona mesmo
 * que a linha não esteja no período ou na página carregada.
 */
export function useAbrirLancamentoPelaUrl(abrir: (l: Lancamento) => void) {
  const [searchParams, setSearchParams] = useSearchParams();
  const id = searchParams.get(PARAM_LANCAMENTO);

  const abrirRef = useRef(abrir);
  useEffect(() => {
    abrirRef.current = abrir;
  });

  useEffect(() => {
    if (!id) return;
    void (async () => {
      const { data, error } = await supabase.from("lancamentos").select("*").eq("id", id).maybeSingle();
      if (error || !data) toast.error("Não foi possível abrir este lançamento");
      else abrirRef.current(data as unknown as Lancamento);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete(PARAM_LANCAMENTO);
          return next;
        },
        { replace: true }
      );
    })();
  }, [id, setSearchParams]);
}
