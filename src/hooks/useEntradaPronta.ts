import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { prefetchDaRota } from "@/lib/entradaPrefetch";

/**
 * Teto do véu (ADR 0069): rede rápida abre a tela já pronta; passou disso, o app aparece
 * e a tela mostra o próprio esqueleto. Eram 4 s parados na marca.
 */
export const TETO_ENTRADA_MS = 600;

/**
 * true quando os dados da primeira tela já estão no cache (ou estourou o teto).
 * Começa assim que a empresa é conhecida, em paralelo com a checagem de assinatura.
 * Sem empresa ainda, não segura nada.
 */
export function useEntradaPronta(
  empresaId: string | undefined,
  pathname: string,
  usuarioId: string | undefined
): boolean {
  const qc = useQueryClient();
  const [pronta, setPronta] = useState(false);
  const rota = useRef(pathname);
  rota.current = pathname;

  useEffect(() => {
    if (!empresaId || !usuarioId) return;
    let ativo = true;
    const concluir = () => {
      if (ativo) setPronta(true);
    };
    const teto = window.setTimeout(concluir, TETO_ENTRADA_MS);
    void Promise.allSettled(prefetchDaRota(qc, rota.current, { empresaId, usuarioId })).then(() => {
      window.clearTimeout(teto);
      concluir();
    });
    return () => {
      ativo = false;
      window.clearTimeout(teto);
    };
  }, [empresaId, usuarioId, qc]);

  return pronta || !empresaId || !usuarioId;
}
