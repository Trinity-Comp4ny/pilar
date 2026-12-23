# Markdown para agentes na landing

Agente que pede `Accept: text/markdown` deve receber Markdown na home (200) e nas URLs que não
existem (404), com `Vary: Accept`. O Firebase Hosting serve arquivo estático e não escolhe por
header, então essas duas respostas passam por um serviço pequeno no Cloud Run
(`apps/marketing/server/`). O resto do site continua estático.

**Estado: desligado.** Sem a variável `MARKETING_MARKDOWN_SERVICE`, a publicação é a de sempre.
O que já vale sem ligar: `/index.md`, `/404.md` e o `<link rel="alternate">` na home.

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

O passo de deploy no Cloud Run ainda não rodou contra um projeto real: conferir no primeiro uso.

## Desligar

Apagar a variável e publicar de novo.

## Conferir

```bash
curl -sS -L -i -H 'Accept: text/markdown' https://www.pilarsoft.com.br/
curl -sS -L -i -H 'Accept: text/html' https://www.pilarsoft.com.br/
curl -sS -L -i -H 'Accept: text/markdown' https://www.pilarsoft.com.br/nao-existe
```
