# Markdown para agentes na landing

Agente que pede `Accept: text/markdown` deve receber Markdown na home (200) e nas URLs que não
existem (404), com `Vary: Accept`. O Firebase Hosting serve arquivo estático e não escolhe por
header, então essas duas respostas passam por um serviço pequeno no Cloud Run
(`apps/marketing/server/`). O resto do site continua estático.

**Estado: ligado em produção desde 28/12/2026.** Sem a variável `MARKETING_MARKDOWN_SERVICE`, a
publicação é a estática de sempre. Em staging segue desligado.

## O que muda ao ligar

- A home passa a sair do Cloud Run. Sem instância mínima há partida a frio na primeira visita
  depois de um tempo parado. O HTML da home segue com `Cache-Control: no-cache`.
- Custo: esperado dentro da cota grátis no volume atual (conferir no alerta de orçamento).

## Ligar (projeto GCP do ambiente; staging primeiro)

1. Ativar as APIs Cloud Run, Cloud Build e Artifact Registry.
2. Dar à service account de deploy: `Cloud Run Admin`, `Cloud Build Editor`,
   `Artifact Registry Administrator`, `Storage Admin` e `Service Account User`.
3. No Environment do GitHub, criar a variável `MARKETING_MARKDOWN_SERVICE` (ex.: `pilar-markdown`).
   Região: `southamerica-east1`, ou `MARKETING_MARKDOWN_REGION`.
4. Publicar o site. O smoke confere o Markdown na home e no 404.

A organização do GCP não deixa dar acesso a `allUsers` (política de domínio). Por isso a
publicação usa `--no-invoker-iam-check`, que abre só este serviço, e testa a URL dele antes de
apontar o site para lá. Na primeira vez, sem isso, a home respondeu 403 (28/12/2026). Projetos
novos também pedem o papel `Cloud Run Builder` na conta padrão do Compute Engine, e
`Service Usage Consumer` na conta de deploy.

## Se a home sair do ar

Apagar a variável e publicar, ou voltar a versão anterior no histórico do Firebase Hosting.

## Desligar

Apagar a variável e publicar de novo.

## Conferir

```bash
curl -sS -L -i -H 'Accept: text/markdown' https://www.pilarsoft.com.br/
curl -sS -L -i -H 'Accept: text/html' https://www.pilarsoft.com.br/
curl -sS -L -i -H 'Accept: text/markdown' https://www.pilarsoft.com.br/nao-existe
```
