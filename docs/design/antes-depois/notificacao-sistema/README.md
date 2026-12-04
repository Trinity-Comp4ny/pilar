# Notificação do sistema (Web Push)

`antes-depois.jpg`: antes = `origin/staging` (d8c0b656), depois = branch `feat/web-push-notificacoes`.
Mesmo dado seed (`npm run dev:mock`, `dev@local.test`), 1440px e 390px, notificações permitidas no navegador.

- **Início:** depois de clicar em "Li e aceito" e em "Primeiros passos". Antes, o cartão dos Termos
  ficava e a pílula não abria. Depois, os Termos saem no clique, o convite de notificação aparece
  (um aviso por vez) e o checklist abre.
- **Configurações:** seção nova "Notificações", com a ativação neste aparelho e a grade por canal
  (No app, E-mail, Aparelho).
