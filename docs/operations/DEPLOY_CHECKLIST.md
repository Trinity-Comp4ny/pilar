# Deploy Checklist — Pilar

Todas as ações que **precisam** ser feitas manualmente (config de dashboards) pra atingir 10/10 em segurança.

---

## 🔴 Supabase Dashboard

### Authentication → Providers → Email

- [ ] **Password Requirements:** Min length 12
- [ ] **Minimum password strength:** Strong
- [ ] **HIBP check (Have I Been Pwned):** Enabled
- [ ] **Disable "Enable new users to sign up":** yes (signup controlado por convite)

### Authentication → MFA

- [ ] **TOTP:** Enabled
- [ ] **Phone:** Disabled (SMS é vulnerável)

### Authentication → Sessions

- [ ] **JWT expiry:** 3600s (1h)
- [ ] **Refresh token rotation:** ON
- [ ] **Refresh token reuse interval:** 10s
- [ ] **Inactivity timeout:** 7 days (hard cap)

### Authentication → Rate Limits

- [ ] **Password sign-in:** 10/h per IP (default é 30)
- [ ] **Password reset:** 4/h per IP
- [ ] **Email sign-up:** 4/h per IP

### Database → Extensions

- [ ] **pgcrypto:** Enabled
- [ ] **pg_cron:** Enabled
- [ ] **pgsodium:** Enabled (para cifrar api_key Asaas)
- [ ] **pgtap:** Enabled (para testes CI)

### Edge Functions → Secrets

- [ ] `SUPER_ADMIN_KEY` = `openssl rand -hex 32`
- [ ] `ALLOWED_ORIGINS` = `https://pilarsoft.com.br,https://app.pilarsoft.com.br`
- [x] `TURNSTILE_SECRET_KEY` = (copiar de Cloudflare após criar widget) (17/08)
- [ ] `ASAAS_WEBHOOK_TOKEN` = fallback global (opcional; por empresa já tem)
- [ ] `RESEND_API_KEY` = chave do Resend (staging e prod têm chaves distintas)
- [ ] `RESEND_FROM` = `Pilar <no-reply@pilarsoft.com.br>` (formato "Nome <endereco>")
- [ ] `RESEND_REPLY_TO` = caixa real que recebe resposta dos e-mails de plataforma (só depois do MX, ver E-mail abaixo)
- [ ] `RESEND_WEBHOOK_SECRET` = o `whsec_...` que o Resend mostra ao criar o webhook (ver seção E-mail)
- [ ] `APP_URL` = `https://app.pilarsoft.com.br`; `PUBLIC_SITE_URL` = `https://www.pilarsoft.com.br` (assets e fontes do e-mail vêm daqui)
- [ ] Depois de ativar o roteamento dos subdomínios, confirmar DNS, TLS e CORS. Incluir cada origem em `ALLOWED_ORIGINS` e definir `CAMPO_ORIGIN` e `PORTAL_ORIGIN` com os endereços do mesmo ambiente. Sem essas variáveis os e-mails continuam usando `APP_URL`.
- [ ] `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET` (credencial OAuth "Aplicativo da Web" do Google Cloud, redirect `https://<projeto>.supabase.co/functions/v1/google-drive-oauth`) e `GOOGLE_DRIVE_TOKEN_KEY` (`openssl rand -base64 32`; trocar a chave invalida as conexões e cada escritório reconecta). Passo a passo na SPEC 163
- [ ] Google Agenda (SPEC 164): mesma credencial OAuth do Drive, com mais um URI de redirecionamento `https://<projeto>.supabase.co/functions/v1/google-calendar`, a Google Calendar API ativada e os escopos `.../auth/calendar.events` e `.../auth/calendar.calendarlist.readonly` na tela de consentimento (escopos sensíveis: verificação do Google com vídeo, sem CASA). Sem secret novo; os crons `google-agenda` (5 min) e `google-agenda-lembretes` (1 min) usam `CRON_SECRET` e os secrets do vault (`app_supabase_url`, `app_cron_secret`)
- [ ] NUNCA `EMAIL_DRY_RUN` em staging/prod (só no `.env` local: sem ele e sem chave, `sendEmail` lança de propósito)

### Database → Backups

- [ ] Confirmar **daily backup ON** (Pro plan)
- [ ] Configurar **retention 7 dias** PITR
- [ ] Script mensal de dump para S3/Backblaze (ver `./DISASTER_RECOVERY.md`)

---

## 🟠 Vercel Dashboard

### Project Settings → Environment Variables (Production)

- [ ] `VITE_SUPABASE_URL` = URL do projeto prod
- [ ] `VITE_SUPABASE_PUBLISHABLE_KEY` = anon key
- [ ] `VITE_SENTRY_DSN` = DSN do projeto Sentry
- [ ] `VITE_SENTRY_ENV` = `production`
- [ ] `VITE_SENTRY_TRACES_SAMPLE_RATE` = `0.1`
- [ ] `SENTRY_AUTH_TOKEN` = auth token com escopo `project:releases` (build-time, sem prefixo VITE_ — não vai pro bundle)
- [ ] `SENTRY_ORG` = `bez-company`
- [ ] `SENTRY_PROJECT` = slug do projeto React no Sentry
- [x] `VITE_TURNSTILE_SITE_KEY` = site key Cloudflare (17/08)

### Project Settings → Security

- [ ] **Deployment Protection:** preview authenticated
- [ ] **Vercel Firewall / Attack Challenge Mode:** enable para login endpoints
- [ ] **Log Drains:** configurar → Axiom/Datadog

---

## 🟡 Cloudflare (Turnstile + WAF opcional)

### Turnstile

- [x] Criar site para `pilarsoft.com.br` (17/08)
- [x] **Mode:** Managed
- [x] Copiar site key → `VITE_TURNSTILE_SITE_KEY`
- [x] Copiar secret key → `TURNSTILE_SECRET_KEY` no Supabase

### WAF (se usar Cloudflare Pro)

- [ ] Rate limit `/login` e `/cliente/login`: 10 req/min por IP
- [ ] Bot Fight Mode: ON
- [ ] Security Level: Medium
- [ ] Challenge passage: 30 min

---

## 🟢 Sentry

- [ ] Criar projeto **React** em sentry.io
- [ ] Copiar DSN → Vercel env var
- [ ] **Alerts → New Alert:**
  - [ ] Critical errors → Slack #security
  - [ ] P95 latency > 5s → Slack #engineering
- [ ] **Integrations → Slack:** conectar workspace
- [ ] **Data Scrubbing:** confirmar rules padrão + custom (nosso código já scrubs)

---

## 🟢 Monitoring externo

### Better Uptime (ou alternativa)

- [ ] Heartbeat check em `https://app.pilarsoft.com.br`
- [ ] Heartbeat em `https://app.pilarsoft.com.br/api/health` (criar endpoint)
- [ ] Alert → Slack / SMS
- [ ] Status page pública: `status.pilarsoft.com.br`

### Status page

- [ ] Better Uptime Status Page ou statuspage.io
- [ ] Componentes: App, API (Supabase), Edge Functions, Portal Cliente
- [ ] Automatic incidents on downtime

---

## 🔵 GitHub

### Environments → Secrets (deploy automatizado)

O deploy do backend é feito por `.github/workflows/deploy-supabase.yml` (CD).
Configurar os Environments `staging` e `production` conforme
[`STAGING_SETUP.md`](./STAGING_SETUP.md):

- [ ] Environment `staging`: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`, `STAGING_SUPABASE_URL`, `STAGING_SUPABASE_ANON_KEY`, `E2E_TEST_EMAIL/PASSWORD`
- [ ] Environment `production`: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF` (prod), `SUPABASE_DB_PASSWORD` (prod) + **Required reviewers** ON

### Settings → Branch Protection (main)

- [ ] Require PR review (1 approver)
- [ ] Require status checks: `CI OK (aggregate gate)` (agrega todos os gates do `ci.yml`) e `CodeQL`
- [ ] Require signed commits (recomendado)
- [ ] Require linear history

### Settings → Code security

- [ ] Dependabot alerts ON
- [ ] Dependabot security updates ON
- [ ] Secret scanning ON
- [ ] Push protection ON

---

## 🟣 Asaas (quando ativar integração)

- [ ] Criar conta sandbox → api_key
- [ ] Cadastrar webhook: `https://<supabase>.functions.supabase.co/asaas-webhook`
- [ ] Copiar webhook_token → admin UI
- [ ] Testar fluxo end-to-end em staging antes de prod

---

## 📧 E-mail (SPEC 095 / 096, ADR 0039)

Checklist por ambiente, na ordem. Tudo aqui é fora do repo; o código já espera cada item.

### Resend

- [ ] Domínio `pilarsoft.com.br` verificado no Resend (SPF/DKIM do subdomínio `send.` já existem)
- [ ] Webhook criado em **Resend → Webhooks** apontando para `https://<project-ref>.supabase.co/functions/v1/resend-webhook`,
      eventos `email.delivered`, `email.delivery_delayed`, `email.bounced`, `email.complained`.
      Copiar o signing secret para `RESEND_WEBHOOK_SECRET` e redeployar a function.
- [ ] Testar: mandar um e-mail para `bounce@resend.dev` (endereço de teste do Resend) e conferir
      `email_envios.status = 'bounce'` e a linha em `email_supressoes`.

### Secrets do deploy de produção (Environment `Production`)

- [x] `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_URL`, `SUPABASE_PROJECT_REF`
- [x] `SUPABASE_ANON_KEY` (chave anon legada, JWT; o smoke de `/health` usa como Bearer). Sem
      ela o job de deploy falha de propósito (`SMOKE_OBRIGATORIO`), em vez de passar sem testar.

### DNS (deliverability; hoje o apex não tem MX nem DMARC, ver gate de lançamento de 28/08)

- [ ] SPF no apex: `v=spf1 include:amazonses.com ~all` (o `send.` do Resend já tem o dele)
- [ ] DMARC: `_dmarc.pilarsoft.com.br TXT "v=DMARC1; p=none; rua=mailto:dmarc@pilarsoft.com.br"`.
      Depois de 2 semanas de relatório limpo, subir para `p=quarantine`.
- [ ] MX: Cloudflare Email Routing (gratuito) encaminhando `contato@`, `privacidade@` e `dmarc@` para
      uma caixa real. Só então preencher `RESEND_REPLY_TO`: reply-to que não recebe é pior que nenhum.

### Banco (uma vez por ambiente, SQL Editor + terminal)

`ALTER DATABASE ... SET` exige superuser, que o Supabase gerenciado não concede
(nem no SQL Editor, nem por `psql` direto com a senha do banco: é bloqueio do
papel `postgres` no projeto, não da sua conta). As credenciais que os crons
(`notificacoes-email-*`, `trial-expiry-daily`, `guardiao-margem-daily`)
precisam para chamar suas edge functions vêm do **Supabase Vault** em vez
disso (migration `20260913000000_cron_secrets_via_vault.sql`). É um `SELECT`
comum, não uma `ALTER DATABASE`, então não esbarra no mesmo bloqueio.

A verificação de quem chama o endpoint usa um segredo **próprio do cron**
(`CRON_SECRET`), não o `SUPABASE_SERVICE_ROLE_KEY` da Supabase: esse env,
mesmo com o nome antigo, silenciosamente passou a valer o formato novo de
chave (`sb_secret_...`, curto) em vez do JWT que a tela de API Keys ainda
mostra, e nenhuma function que comparava contra o JWT nunca mais bateu (achado
em staging 08/09, migration `20260914000000_cron_secret_proprio.sql`). Gerar
uma vez por ambiente e gravar **o mesmo valor** nos dois lados:

- [ ] Gerar: `openssl rand -hex 32`
- [ ] Terminal: `supabase secrets set CRON_SECRET='<valor>' --project-ref <project-ref>`
- [ ] SQL Editor:
      `sql
SELECT vault.create_secret('https://<project-ref>.supabase.co', 'app_supabase_url', 'URL do próprio projeto');
SELECT vault.create_secret('<mesmo valor de CRON_SECRET>', 'app_cron_secret', 'Segredo compartilhado só entre os cron jobs e as edge functions de cron');
`
      (sem eles, `notificacoes_email_disparar()`, `trial_expiry_disparar()` e
      `guardiao_margem_disparar()` pulam com `NOTICE`, sem lançar erro; se os
      dois lados não baterem, a edge function responde 401)
- [ ] Monitor de cron do banco no Sentry (migration `20261012000000`): mesmo DSN do Sentry das edge
      functions, ambiente `staging` ou `production`:
      `sql
SELECT vault.create_secret('<SENTRY_DSN>', 'app_sentry_dsn', 'DSN para check-in de cron');
SELECT vault.create_secret('production', 'app_sentry_env', 'Ambiente do check-in de cron');
`
- [ ] **Verificar de verdade** (o job fica `succeeded` no `cron.job_run_details` mesmo pulando o
      disparo, foi assim que produção ficou um mês sem expirar trial):
      `SELECT public.ops_saude_crons();` → `secrets_faltando: []`, e
      `curl https://<project-ref>.supabase.co/functions/v1/health` → `"crons":"ok"`.
      Depois do primeiro horário de cada job, `SELECT status_code, count(*) FROM net._http_response GROUP BY 1;`
      só com `200` (401 = `CRON_SECRET` diferente dos dois lados).
- [ ] Conferir `SELECT jobname, schedule FROM cron.job WHERE jobname LIKE 'notificacoes-email-%';`
      → `*/5 * * * *` (imediato) e `0 11 * * 1` (semanal, segunda 08:00 BRT)
- [ ] Sentry → Crons: monitores `notificacoes-email-imediato` e `notificacoes-email-semanal` aparecem no
      primeiro check-in (ADR 0036)

### Verificação ponta a ponta em staging

- [ ] `npm run email:preview` local bate com o que chega: mandar um de cada (auth, cobrança, notificação)
      e abrir no Gmail web, Gmail Android, Apple Mail e Outlook. Geist só aparece nos Apple/Outlook Mac
      (esperado); a faixa de morros carrega de `www.pilarsoft.com.br/email/wave-v1.png`.
- [ ] Criar uma notificação `high` numa empresa de teste, esperar 5 minutos sem ler, receber o e-mail
      imediato, e conferir `notificacoes.email_enviado_em` preenchido e `email_envios.tipo = 'notificacao_imediata'`.
- [ ] Rodar o semanal na mão: `SELECT public.notificacoes_email_disparar('semanal');` e receber o resumo.
- [ ] Clicar em "Gerenciar notificações por e-mail" no rodapé → app abre o diálogo de preferências.
- [ ] Empresa sem e-mail cadastrado tentando enviar cobrança → 422 com a mensagem certa no toast.

## 🕐 Edge Functions — Agendamentos (Cron)

### trial-expiry-cron

A edge function `trial-expiry-cron` roda de hora em hora (SPEC 104): expira trials vencidos, converte
quem ativou o plano e envia os avisos D-7 e D-1 e o e-mail de teste encerrado.
A migration `20260514300002_setup_trial_expiry_cron.sql` tenta criar o job via `pg_cron` automaticamente.
Se `pg_cron` não estiver disponível, configure manualmente:

**Opção A — Supabase Dashboard (recomendado)**

1. Acessar **Supabase Dashboard → Edge Functions → trial-expiry-cron**
2. Aba **Schedule**
3. Cron expression: `0 7 * * *` (07:00 UTC = 04:00 BRT)
4. Method: `POST`
5. Body: `{}`
6. Headers: `Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>`

**Opção B — pg_cron manual via SQL Editor**

A migration `20260913000000_cron_secrets_via_vault.sql` já cria o job chamando
`public.trial_expiry_disparar()`, que lê as credenciais do Vault (ver seção
"Banco" acima). Só rode isto se o `pg_cron` não tiver aplicado a migration:

```sql
SELECT cron.schedule('trial-expiry-daily', '0 7 * * *', 'SELECT public.trial_expiry_disparar();');
```

**Variáveis de ambiente obrigatórias na Edge Function**

- [ ] `RESEND_API_KEY` — chave da Resend para envio de emails
- [ ] `SUPABASE_SERVICE_ROLE_KEY` — gerado automaticamente pelo Supabase (já disponível em Edge Functions)
- [ ] `SUPABASE_URL` — gerado automaticamente pelo Supabase (já disponível em Edge Functions)
- [ ] `ALLOWED_ORIGINS` — ex: `https://app.pilarsoft.com.br` (para montar billingUrl no email)
- [ ] `CRON_SECRET` — gerado por você (`openssl rand -hex 32`), o mesmo valor que vai no Vault como `app_cron_secret` (ver "Banco" acima)

**Validação**

- [ ] Invocar manualmente via Dashboard: body `{}`, header `Authorization: Bearer <CRON_SECRET>` (não o service_role_key, ver seção "Banco" acima)
- [ ] Checar resposta `{ "processed": N, "expired": N, "warned": N }`
- [ ] Verificar `admin_audit_logs` para entradas de `trial_expired` / `trial_warning_sent_d*`

---

## 🧪 Validação final

O deploy do backend é **automático** (push → CI → `Deploy Supabase`). Não rode
`db push` / `functions deploy` à mão — deixe o CD fazer. Após o merge:

```bash
npm run gen:types   # regenerar tipos após migration (local)
git add -A && git commit -m "chore: regen types" && git push
```

> Se precisar de deploy manual de emergência (CD fora do ar), os `verify_jwt`
> já vivem em `config.toml`, então basta `supabase db push` + `supabase functions deploy`
> (sem `--no-verify-jwt`).

Smoke test:

- [ ] Login com senha fraca → bloqueado
- [ ] Login 11x com senha errada → bloqueado (rate limit)
- [ ] Admin sem MFA → redirect pra `/profile` com toast
- [ ] MFA enroll → backup codes gerados
- [ ] Signup sem convite → bloqueado
- [ ] Upload arquivo .exe renomeado pra .pdf → magic bytes detecta e bloqueia
- [ ] `SELECT audit_log_verify_chain()` → 0 tampered
- [ ] Sentry recebe evento de teste (`throw` em componente dev)
- [ ] CSP não quebra nenhuma feature em staging
- [ ] Idle 30 min admin → sessão expira
- [ ] Reset de senha → revoga todas sessões

### Autodesk (projetos e disciplinas)

Cadastre no Autodesk Platform Services um aplicativo web confidencial com a Data Management API e callback exato
`https://<referencia-do-supabase>.supabase.co/functions/v1/autodesk` para o ambiente.
Configure os secrets da Edge Function `AUTODESK_CLIENT_ID`, `AUTODESK_CLIENT_SECRET` e
`AUTODESK_TOKEN_KEY` (32 bytes aleatórios em base64, estável por ambiente). Confira `APP_URL` antes do deploy.
Aplique a migração autodesk_disciplinas e publique a função autodesk. Configure o gateway da função autodesk para receber o callback GET sem JWT do Supabase. A função valida o estado OAuth de uso único no GET e autentica o usuário no POST.
Cada pessoa conecta sua conta com escopo data:read. O administrador do hub Autodesk pode precisar habilitar o aplicativo.

Em staging, conecte uma conta com acesso a um projeto de teste, selecione o mesmo modelo em duas disciplinas,
abra o modelo com uma conta autorizada, desvincule-o de uma disciplina e confira a outra.
Ao desconectar a conta na Pilar, os vínculos do escritório continuam disponíveis e as credenciais locais são excluídas.
