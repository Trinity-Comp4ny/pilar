import { captureException } from "../_shared/sentry.ts";

/**
 * Gravações do turno que a resposta não precisa esperar (mensagem, run, passos da timeline).
 * Rodam em ordem, porque uma depende da outra, mas ao lado da consulta. Quem abre a fila chama
 * `esperar` antes de encerrar a requisição: a função pode ser desligada logo depois.
 */
export function filaDeGravacao() {
  let fim: Promise<unknown> = Promise.resolve();
  return {
    por(gravar: () => PromiseLike<unknown>): void {
      fim = fim.then(gravar).catch((e) => captureException(e, { fn: "ai-chat", tags: { etapa: "gravar" } }));
    },
    esperar: async (): Promise<void> => void (await fim),
  };
}
export type FilaDeGravacao = ReturnType<typeof filaDeGravacao>;
