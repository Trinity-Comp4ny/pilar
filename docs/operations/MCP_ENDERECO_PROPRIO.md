# Endereço próprio do conector MCP

O conector (SPEC 151) atende em um endereço da Pilar, um por ambiente:

| Ambiente | Endereço                               | Projeto GCP         | Destino                    |
| -------- | -------------------------------------- | ------------------- | -------------------------- |
| Staging  | `https://staging.mcp.pilarsoft.com.br` | `pilarsoft-staging` | função `mcp` de staging    |
| Produção | `https://mcp.pilarsoft.com.br`         | `pilarsoft-prod`    | função `mcp` de produção   |

Caminho: Firebase Hosting (domínio e HTTPS) → Cloud Run `pilar-mcp` (`infra/mcp-endereco`) → Edge
Function. O repasse só conhece `/` e `/.well-known/oauth-protected-resource`; o resto é 404. Não
autentica nem registra nada. O endereço antigo (`<ref>.supabase.co/functions/v1/mcp`) continua
funcionando para quem já conectou.

O login ainda passa por `<ref>.supabase.co/auth/v1`: o Supabase Auth não troca o emissor nem com o
domínio customizado pago ([documentação](https://supabase.com/docs/guides/ai-tools/byo-mcp#use-a-custom-domain)).

## Ligar em um ambiente

A ordem importa: a função nova precisa estar no ar antes do passo 3.

1. Criar o site do Hosting no projeto do ambiente (`pilarsoft-mcp-staging` ou `pilarsoft-mcp`).
2. No Environment do GitHub: `FIREBASE_SITE_MCP` (id do site) e `MCP_PUBLIC_URL` (endereço da tabela).
   Em produção, também a variável de repositório `MCP_PRODUCAO=true`. O próximo deploy publica o repasse.
3. No Supabase do ambiente, o secret `MCP_PUBLIC_URL` com o mesmo valor.
4. Conectar o domínio ao site no Firebase e criar o registro que ele pedir no DNS (Vercel). Esperar o HTTPS.
5. Staging: `PILAR_MCP_SMOKE_PROPRIO=1 node scripts/mcp-smoke-staging.mjs`. Depois conectar o Claude e o
   ChatGPT de verdade pelo endereço novo.
6. Só então `VITE_MCP_URL` no Environment: é o que troca o endereço que a pessoa copia em Integrações.

Fazer em produção antes de publicar nos diretórios: trocar depois obriga todo mundo a reconectar.

Desligar: apagar `VITE_MCP_URL`. Quem conectou pelo endereço próprio depende dele continuar no ar.
