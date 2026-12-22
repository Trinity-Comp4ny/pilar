# ADR 0070: O SDK do Sentry chega depois da primeira pintura

**Data:** 2026-12-22  
**Status:** Accepted

## Contexto

O carregamento inicial do app encostou no limite do CI (344,5 kB gzip) e o teto subiu mais de dez vezes desde
novembro para caber. O SDK do Sentry era o maior item da entrada: ~53 kB gzip que toda pessoa baixava antes de
ver a primeira tela.

- **Subir o teto de novo**: não resolve, só adia.
- **SDK só no primeiro erro** (como na LP): perde tracing, web vitals e replay.
- **SDK logo depois da primeira pintura, com fila até lá**: mantém tudo e tira o peso da frente.

## Decisão

`src/lib/monitoring.ts` vira uma fachada sem o SDK. A implementação fica em `src/lib/monitoringSentry.ts` e vem por
`import()` depois da primeira pintura, com o navegador ocioso (até 2 s). Até ela chegar:

- toda chamada (`setUser`, breadcrumb, mensagem, métrica, exceção) espera numa fila de até 100, na ordem;
- `window.onerror` e promise sem catch são guardados e enviados como não tratados;
- um erro antecipa o download;
- `captureException` devolve na hora o código do evento, que sai com esse mesmo código (a tela de erro o mostra).

Se o download falhar, tenta de novo até 3 vezes, e outra a cada erro novo. Essa falha não recarrega a página: o
`staleChunkReload` ignora o `vite:preloadError` que vem dela.

**Ninguém importa `monitoringSentry.ts` nem `@sentry/react` de forma estática.** O `check-bundle-size` reprova se o
arquivo voltar ao carregamento inicial.

## Consequências

**Positivas:**

- Entrada de 131,6 para 80,7 kB, carregamento inicial de 344,5 para 293,3 kB (gzip).

**Negativas:**

- Erro seguido de aba fechada antes de o SDK chegar se perde.
- Requisições feitas antes de o SDK chegar não ganham span próprio com cabeçalhos e status.
- A abertura da página é registrada na rota em que o SDK encontra a pessoa. Quem cai em `/login` por
  redirecionamento passa a contar como `/login`, que já não é enviado (`IGNORED_TX_ROUTES`).
- Evento que esperou na fila sai com o horário do envio, alguns instantes depois do erro.

## Decisões relacionadas

- [ADR 0027](./0027-sentry-metrics-e-agent-replay-completo.md) e
  [ADR 0036](./0036-sentry-cron-monitoring-profiling-deploy-tracking.md): replay e profiling seguem pela CDN, agora
  a partir de `monitoringSentry.ts`.
