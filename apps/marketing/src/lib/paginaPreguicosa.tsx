import { lazy } from "react";
import { isStaleChunkError, tentarReloadPorChunkVelho } from "../../../../src/lib/staleChunkCore";

/**
 * `lazy` para as páginas da landing. Publicar o site troca o nome dos arquivos: quem já
 * estava com ele aberto pede um que não existe mais. Recarrega uma vez, porque o HTML
 * novo aponta para os arquivos certos; se repetir, o erro sobe para `LimiteDaRota`.
 *
 * Vale só para página. Sentry e PostHog também são imports dinâmicos, e a falha deles
 * não pode recarregar o site de quem está lendo.
 */
export function carregarPagina<T>(importar: () => Promise<T>): Promise<T> {
  return importar().catch((erro: unknown) => {
    // Recarregando: fica pendente para o fallback do Suspense segurar a tela até lá.
    if (isStaleChunkError(erro) && tentarReloadPorChunkVelho()) return new Promise<T>(() => {});
    throw erro;
  });
}

export const paginaPreguicosa = ((importar) => lazy(() => carregarPagina(importar))) as typeof lazy;
