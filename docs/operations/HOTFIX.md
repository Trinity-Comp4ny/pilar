# Hotfix de código (sem release inteiro)

Para corrigir um bug de feedback (ou incidente) em produção **sem** promover tudo que está em
`staging`. O release normal (`GIT_E_RELEASE.md`) continua sendo o caminho de feature.

## Por que existe

`staging` costuma estar dezenas de arquivos à frente de `main`. O deploy de produção roda a cada push
em `main` (job `deploy-production` do `ci.yml`, com aprovação do Environment `Production`), então um
commit pequeno em `main` sobe sozinho. O release é um commit com a árvore de `staging`
(`read-tree`): **hotfix que não volta para `staging` é apagado no próximo release**.

## Passo a passo

1. `scripts/hotfix.sh novo <slug>` cria `hotfix/<slug>` a partir de `origin/main`.
2. Corrija só o bug, com teste. Commit em inglês, com a linha `Feedback: <id>` (botão "Copiar linha
   do commit" no detalhe do feedback) e `Closes #N` se houver issue.
3. PR para **`main`**, título `fix(...)` e rótulo de hotfix no corpo. Todos os checks verdes.
4. Merge com `gh pr merge <n> --admin --rebase --delete-branch`. Use **rebase**, não squash: a
   mensagem do commit (com `Feedback:`) precisa chegar em `main`. A aprovação do Environment
   `Production` libera o deploy.
5. Espelhe em staging: `scripts/hotfix.sh espelhar <sha-do-commit-em-main>`, PR para `staging`,
   merge `--rebase --delete-branch`. Conflito aqui é normal (a tela pode ter mudado em `staging`):
   resolva mantendo a intenção do hotfix.
6. Confirme: o `feedback-sync` marcou o feedback como `resolvido` ao chegar em `main`.

## O que NÃO é hotfix

- Migration: tem fluxo próprio (`.github/workflows/hotfix-prod-migration.yml`, uma migration por vez).
  Hotfix de código que depende de migration nova não entra por aqui: vira release.
- Feature, refatoração ou "já que estou aqui". Um bug, um commit.
- Correção que mexe em tela: vale a regra de mostrar a tela antes de abrir a PR.

## Higiene

- Depois do merge dos dois lados, apague as branches (`--delete-branch`) e a worktree.
- No próximo release, `git diff --stat origin/main origin/staging` deve voltar a ser vazio.
