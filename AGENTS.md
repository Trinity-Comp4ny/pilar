# Instruções do repositório Pilar

Leia `CLAUDE.md` para convenções e comandos do projeto. Para mudanças em tela, consulte também
`docs/design/PILAR_DESIGN_SYSTEM.md`.

## Abertura de pull requests

- Use `origin/staging` como base da branch e `staging` como destino da PR. Siga
  `.github/PULL_REQUEST_TEMPLATE.md`. Escreva título e descrição em inglês, com o identificador
  do ClickUp no título quando a tarefa tiver um. Descreva o que mudou, por quê, como o
  comportamento foi verificado e quais validações ainda estão pendentes.
- Em mudanças visuais, siga `docs/design/ANTES_DEPOIS_PR.md` **antes de abrir a PR**.
  Capture o antes na base e o depois na branch com a mesma rota, estado e dados fictícios
  ou seed. Use 1440 px no desktop e 390 px quando a mudança afetar o celular.
  Compare lado a lado, com os rótulos **ANTES** e **DEPOIS**, e grave em
  `docs/design/antes-depois/<spec-ou-pr>/`. Embuta as imagens no corpo da PR com URLs
  fixadas no SHA e confira que renderizam. Informe quando a captura usa o componente
  real com dados simulados. Sem mudança visual, indique isso em uma linha.
- Atribua toda PR aberta para o Matheus, usuário GitHub `MRezende0`, no campo **Assignees**.
  Com GitHub CLI, use `gh pr create --base staging --assignee MRezende0 --body-file <arquivo>`.
  Se usar a API ou o conector, atribua logo após criar. Releia a PR e confirme o assignee,
  o conteúdo do diff, a base e as imagens antes de reportá-la como pronta.
