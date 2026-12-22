/**
 * Detecção de chunk velho e recarga com guarda anti-loop, sem dependência nenhuma: o
 * app usa por `staleChunkReload.ts` (com a história completa) e a landing por
 * `apps/marketing/src/lib/paginaPreguicosa.tsx`.
 */
const RELOAD_FLAG_KEY = "pilar:stale-chunk-reload";
const JANELA_ANTI_LOOP_MS = 60_000;

/**
 * Assinaturas de chunk velho. Genéricas de propósito: cada navegador escreve a
 * mensagem de import falho de um jeito, e a de `default` undefined vem de dentro
 * do React, sem menção a módulo.
 */
const ASSINATURAS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  // Chrome quando o host devolve index.html no lugar do .js: "Failed to load
  // module script: Expected a JavaScript module script but the server responded
  // with a MIME type of 'text/html'".
  /failed to load module script/i,
  /mime type of 'text\/html'/i,
  // Safari no mesmo caso (PILAR-37): "'text/html' is not a valid JavaScript MIME type."
  /'text\/html' is not a valid javascript mime type/i,
  // React.lazy recebeu um módulo sem `default` (o caso do fallback de SPA).
  /cannot read propert(y|ies) of undefined \(reading 'default'\)/i,
  /undefined is not an object \(evaluating '[^']*\.default'\)/i,
];

export function isStaleChunkError(erro: unknown): boolean {
  const msg = erro instanceof Error ? `${erro.name}: ${erro.message}` : typeof erro === "string" ? erro : "";
  if (!msg) return false;
  return ASSINATURAS.some((re) => re.test(msg));
}

/**
 * Recarrega uma vez por aba. Retorna true quando assumiu o caso, para quem chamou
 * saber que não precisa mostrar erro ao usuário.
 */
function reloadRecente(agora: number): boolean {
  const ultimo = Number(sessionStorage.getItem(RELOAD_FLAG_KEY));
  return Number.isFinite(ultimo) && ultimo > 0 && agora - ultimo < JANELA_ANTI_LOOP_MS;
}

export function tentarReloadPorChunkVelho(agora: number = Date.now()): boolean {
  try {
    if (reloadRecente(agora)) return false;
    sessionStorage.setItem(RELOAD_FLAG_KEY, String(agora));
  } catch {
    // Aba privada ou storage bloqueado: sem guarda de loop, não arrisca reload.
    return false;
  }
  window.location.reload();
  return true;
}
