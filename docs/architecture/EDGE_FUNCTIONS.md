# Catálogo das Edge Functions

<!-- Gerado por scripts/edge-functions-catalog.mjs a partir de supabase/functions/CATALOGO.json.
     Não editar à mão: edite o CATALOGO.json e rode `node scripts/edge-functions-catalog.mjs`. -->

86 funções. **Chamada por**: app (chamada no código do front), cron (pg_cron nas
migrations) ou origem externa declarada no manifesto. **Login**: `verify_jwt` do `config.toml`
(JWT aceita a chave anon; "própria" = a função faz a autorização). **Secrets**: lidos direto
na pasta da função (o que vem de `_shared`, como a chave do Gemini, não aparece).
**Sem chamador conhecido**: nenhuma das origens
acima; candidata a remoção, lembrando que apagar o código não despublica a função no Supabase.

## IA

| Função | O que faz | Chamada por | Login | Secrets | Teste |
| --- | --- | --- | --- | --- | --- |
| `ai-chat` | Copiloto do chat: classifica a intenção e responde com dados do usuário (só leitura, RLS do próprio usuário). | app | JWT | `AI_CHAT_FERRAMENTAS` `AI_GATEWAY_API_KEY` `GEMINI_API_KEY` `MCP_PROJETOS_WRITE_ENABLED` `SUPABASE_URL` | sim |
| `ai-cotacao-import` | Lê PDF ou imagem de orçamento de fornecedor e extrai os itens (Gemini, spec 023). | app | JWT |  | sim |
| `ai-estimativa-itens` | Lê a descrição da obra e devolve só itens do catálogo da estimativa, com quantidade, o que ficou de fora e o que faltou saber; nunca preço nem prazo (Gemini, SPEC 138). | app | JWT | `AI_GATEWAY_API_KEY` `GEMINI_API_KEY` | sim |
| `ai-import-financeiro` | Extrai lançamentos do texto de um extrato ou fatura (spec 017). | app | JWT |  | sim |
| `arquivo-ler` | Transcreve a foto ou o PDF sem texto que a pessoa mandou no chat dos agentes, para ele responder sobre o conteúdo; não guarda o arquivo nem o texto (Gemini, SPEC 225). | app | JWT |  | sim |
| `ata-analisar` | Lê a ata de uma reunião de projeto e guarda pendências, decisões e perguntas com o trecho que as sustenta; não cria apontamento (Gemini, SPEC 187). | app | JWT |  | sim |
| `comprovante-ler` | Lê a foto ou o PDF de um comprovante e devolve os campos da despesa para a pessoa conferir; não guarda o arquivo nem lança (Gemini, SPEC 196). | app | JWT |  | sim |
| `mcp` | Conector MCP da Pilar para ChatGPT, Claude e outros clientes: OAuth 2.1 pelo Supabase Auth, seis ferramentas de leitura com o token e a RLS do usuário, e preparação financeira para revisão humana exclusivamente em staging, com flag desligada por padrão e consentimento granular (SPEC 151). | app, clientes MCP (ChatGPT, Claude) com token OAuth do usuário | própria | `APP_URL` `MCP_FINANCEIRO_WRITE_ENABLED` `MCP_PROJETOS_WRITE_ENABLED` `MCP_PUBLIC_URL` `MCP_TAREFAS_WRITE_ENABLED` `SUPABASE_ANON_KEY` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `projeto-perguntar` | Responde sobre um projeto só com atas, documentos, apontamentos, escopo e disciplinas que a pessoa já vê, sempre com o trecho da fonte (Gemini, SPEC 189). | app | JWT |  | sim |
| `proposta-ler` | Lê a proposta em PDF ou foto e devolve os dados do projeto para a pessoa conferir; não guarda o arquivo nem cria projeto (Gemini, SPEC 202). | app | JWT |  | sim |
| `proposta-rascunho` | Separa o briefing do cliente em itens de escopo, cada um com o trecho que o sustenta, e lista o que falta perguntar; nunca preço nem prazo, e não grava nada (Gemini, SPEC 207). | app | JWT |  | sim |
| `resumo-semanal` | Resumo semanal do Início: lê os fatos da semana pelo RLS de quem pediu (empresa para quem vê dinheiro, pessoa para os demais), o modelo redige e o código confere os números (SPEC 121). | app | JWT |  | sim |

## Assinatura do Pilar (Asaas da plataforma)

| Função | O que faz | Chamada por | Login | Secrets | Teste |
| --- | --- | --- | --- | --- | --- |
| `ativar-plano` | Tokeniza o cartão no trial sem cobrar e grava o consentimento datado (SPEC 098). | app | JWT | `ALLOWED_ORIGINS` `SUPABASE_ANON_KEY` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `exportar-dados-empresa` | Admin exporta os dados da empresa em CSV (zip, link assinado de 10 min), inclusive com a assinatura suspensa. | app, botão Exportar dados na tela Acesso suspenso (a ligar na etapa 3) | JWT | `SUPABASE_ANON_KEY` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `pilar-checkout-create` | Checkout público da Pilar: cria cliente e cobrança na Asaas da plataforma. | app | própria | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `pilar-checkout-status` | Consulta pública do status de pagamento do checkout. | app | própria | `ALLOWED_ORIGINS` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `pilar-checkout-webhook` | Eventos da Asaas da plataforma: libera signup, renova assinatura, credita tokens, inadimplência. | Asaas da plataforma (webhook) | própria | `ALLOWED_ORIGINS` `ASAAS_PLATFORM_WEBHOOK_TOKEN` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `pilar-subscription-manage` | Troca de plano e cancelamento da assinatura da Pilar pelo admin da empresa. | app | JWT | `SUPABASE_ANON_KEY` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `pilar-token-pack-create` | Compra avulsa de pacote de tokens de IA (SPEC 077/080). | app | JWT | `SUPABASE_ANON_KEY` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `verificar-documento` | Sobe a empresa para o nível Prata ao informar CNPJ ou CPF (SPEC 098). | app | JWT |  | sim |

## Cobrança do cliente da empresa

| Função | O que faz | Chamada por | Login | Secrets | Teste |
| --- | --- | --- | --- | --- | --- |
| `cliente-avisos-cron` | Cron: avisa o cliente que o comprovante foi confirmado ou recusado e manda o lembrete de vencimento de quem ligou o serviço (SPEC 205). | cron | própria | `CRON_SECRET` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `cobranca-enviar` | Envia ao cliente o e-mail de cobrança que o agente de acompanhamento preparou, só depois da aprovação do usuário (SPEC 148). | app | JWT | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |

## Portal do cliente

| Função | O que faz | Chamada por | Login | Secrets | Teste |
| --- | --- | --- | --- | --- | --- |
| `invite-cliente-portal` | Convida o cliente para o portal (manda o e-mail antes de gravar). | app | JWT | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `portal-aprovar-proposta` | Cliente aprova proposta pelo portal (auth pelo token do portal). | app | própria | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `portal-arquivos` | Portal do cliente: lista e baixa os arquivos da pasta Cliente do projeto no Google Drive do escritório; só do cliente da sessão (SPEC 163). | app | própria | `SUPABASE_ANON_KEY` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `portal-avisar-mensagem` | Avisa por e-mail o cliente do portal quando o escritório escreve na conversa (um e-mail por janela de 30 minutos). | app | JWT | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `portal-avisar-solicitacao` | Avisa por e-mail os acessos do portal do cliente quando o escritório cria uma solicitação (projeto ou obra). | app | JWT | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `portal-entrega-download` | URL assinada de 5 minutos para arquivo de entrega do portal. | **sem chamador conhecido** | própria | `SUPABASE_ANON_KEY` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `portal-get-projeto` | Dados do projeto para o portal (auth pelo token do portal). | **sem chamador conhecido** | própria | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `portal-informar-pagamento` | Cliente do portal informa que pagou uma parcela e manda o comprovante; o escritório confere e dá a baixa (SPEC 203). | app | própria | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `portal-obra-fotos` | URLs assinadas das fotos curadas do diário e dos registros liberados ao cliente, para o portal (spec 087, SPEC 135). | app | JWT | `SUPABASE_ANON_KEY` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `portal-resumo-semana` | Resumo da semana da obra para o portal do cliente, escrito pela IA só com os registros liberados e guardado até o conjunto mudar (SPEC 135). | app | JWT | `SUPABASE_ANON_KEY` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `reset-cliente-portal-password` | Redefine a senha do cliente do portal (e-mail antes de mexer na conta). | app | JWT | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `upload-portal-entrega` | Upload autenticado de arquivo de entrega para o portal. | **sem chamador conhecido** | JWT | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |

## Pilar Campo

| Função | O que faz | Chamada por | Login | Secrets | Teste |
| --- | --- | --- | --- | --- | --- |
| `campo-registro-arquivos` | URLs assinadas das fotos e do áudio dos PRÓPRIOS registros de obra, para a conta de campo (token). SPEC 135. | app | JWT | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `campo-registro-criar` | Registro de obra do Pilar Campo (áudio, foto, texto), autorizado pelo token de campo: guarda e responde na hora, a IA organiza em segundo plano. SPEC 135. | app | JWT | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `campo-upload-foto` | Upload de foto do Pilar Campo, autorizado pelo token de campo (conta sem usuário Supabase). | app | JWT | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `invite-campo` | Emite credencial de acesso do Pilar Campo para a equipe de obra. | app | JWT | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `registro-criar` | Registro de obra gravado pelo escritório (áudio, foto, texto), autorizado pelo JWT do usuário: guarda e responde na hora, a IA organiza em segundo plano. SPEC 135. | app | JWT | `SUPABASE_ANON_KEY` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `registro-reprocessar` | Tentar de novo a organização de um registro de obra que falhou; vale para o escritório (JWT) e para o campo (token). SPEC 135. | app | JWT | `SUPABASE_ANON_KEY` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |

## Obras (links públicos de cotação)

| Função | O que faz | Chamada por | Login | Secrets | Teste |
| --- | --- | --- | --- | --- | --- |
| `cotacao-link` | Cotação por link (SPEC 144): o fornecedor consulta a cotação e envia preço e prazo sem login. Autorizado pelo token no corpo (só o hash fica no banco); token inexistente, expirado ou revogado responde igual. | app | JWT | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `obra-projeto-ler` | Dispara o leitor de projetos no Cloud Run depois do envio de DWG/IFC na obra (SPEC 174, ADR 0067). | app | JWT | `LEITOR_JOB` `LEITOR_PROVEDOR` | sim |

## Membros e acesso

| Função | O que faz | Chamada por | Login | Secrets | Teste |
| --- | --- | --- | --- | --- | --- |
| `delete-user` | Remove membro (bloqueia o login e desativa, sem apagar: SPEC 116): admin só da própria empresa e nunca ultra admin; ultra admin de qualquer empresa. | app | JWT |  | sim |
| `invite-user` | Convida, reenvia e cancela convite de membro da empresa. | app | JWT |  | sim |

## Autenticação

| Função | O que faz | Chamada por | Login | Secrets | Teste |
| --- | --- | --- | --- | --- | --- |
| `acesso-login` | Porta do login de Campo e Portal do cliente: confere o Turnstile e chama campo_login/portal_login com o IP real do visitante. | app | própria | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` `TURNSTILE_SECRET_KEY` | sim |
| `auth-email-hook` | Hook de e-mail do Supabase Auth: monta convite e recuperação de senha e envia pelo Resend. | Supabase Auth (hook de e-mail) | própria | `AUTH_HOOK_SEND_EMAIL_SECRET` | sim |
| `convidado-esqueci-senha` | Público: "Esqueci a senha" do Portal do Cliente e do Pilar Campo. Envia link de 1 hora sem mexer na senha atual; resposta igual exista a conta ou não. | app | própria | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |

## E-mail

| Função | O que faz | Chamada por | Login | Secrets | Teste |
| --- | --- | --- | --- | --- | --- |
| `aviso-legal-admins` | Ultra admin manda por e-mail um aviso legal do catálogo (ex.: Termos de Uso 2.0) a todos os administradores ativos, sem duplicar quem já recebeu. Cumpre o aviso de 30 dias da cláusula 15 e do Anexo A5 dos Termos. | app, aba Pedidos LGPD do ultra admin | JWT |  | sim |
| `exportar-dados-titular` | Atende o pedido de exportação de dados (LGPD art. 18): monta a cópia, guarda em bucket privado e manda link de 7 dias (SPEC 115). | cron, trigger notify_data_export_request (pg_net) | própria | `DATA_DELETION_NOTIFY_SECRET` `LGPD_DPO_EMAIL` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `proposta-link` | Abre e aceita uma versão de proposta por token, com limite de requisições e URL temporária do PDF. | app | própria | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `resend-webhook` | Recebe o status de entrega do Resend e fecha o ciclo do e-mail enviado. | Resend (webhook) | própria | `RESEND_WEBHOOK_SECRET` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `send-data-deletion-notification` | E-mail de confirmação de exclusão de dados (LGPD), disparado por trigger. | cron | própria | `APP_URL` `DATA_DELETION_NOTIFY_SECRET` `LGPD_DPO_EMAIL` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `send-invoice-reminder` | Lembrete de cobrança por e-mail para cliente da empresa. | **sem chamador conhecido** | JWT | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `send-manual-client-email` | E-mail manual da empresa para um cliente dela (nunca endereço livre). | app | JWT |  | sim |
| `send-proposta-email` | Envia a proposta por e-mail ao cliente. | app | JWT | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |

## Jobs agendados (pg_cron)

| Função | O que faz | Chamada por | Login | Secrets | Teste |
| --- | --- | --- | --- | --- | --- |
| `aviso-ultra-admin-email` | Disparada pelo trigger de notificacoes (pg_net): manda por e-mail, na hora, cada aviso de plataforma do ultra admin (feedback, novo cadastro, ativar plano bloqueado). SPEC 113. | cron | própria | `CRON_SECRET` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `clima-obras-cron` | Cron diário: cruza quatro modelos de previsão e grava, por obra em aberto, quantos indicam chuva em cada dia (SPEC 226). | cron | própria | `CRON_SECRET` `OPEN_METEO_API_KEY` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `guardiao-margem-cron` | Cron diário: prepara rascunho de aditivo, sustentado pelas despesas do projeto, quando ele estoura o orçamento (specs 081 e 107). | cron | própria | `CRON_SECRET` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `notificacoes-email-cron` | Cron: manda por e-mail o que está na central de notificações e ninguém leu. | cron | própria | `CRON_SECRET` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `notificacoes-push` | Leva a notificação da central para a notificação do sistema no computador e no celular (Web Push), chamada pelo gatilho de notificacoes. | cron | própria | `CRON_SECRET` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` `VAPID_PRIVATE_KEY` `VAPID_PUBLIC_KEY` `VAPID_SUBJECT` | sim |
| `projeto-monitoramento-cron` | Monitoramento de metadados de pastas autorizadas do Google Drive e Autodesk; desativado por padrão. | cron, cron interno (ativação controlada) | própria | `AUTODESK_CLIENT_ID` `AUTODESK_CLIENT_SECRET` `AUTODESK_TOKEN_KEY` `CRON_SECRET` `PROJETO_MONITORAMENTO_ENABLED` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `reconciliar-assinaturas` | Cron diário: compara cada assinatura da Pilar com o Asaas e avisa o ultra admin das divergências (SPEC 114). | cron | própria | `CRON_SECRET` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `registro-audio-limpar` | Cron: apaga o áudio do registro de obra após 12 meses, de conta de campo excluída e arquivos órfãos (ADR 0062). | cron | própria | `CRON_SECRET` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `retencao-pos-trial` | Cron: avisos e exclusão de empresa depois do trial vencido (SPEC 098 Fase 3). | cron | própria | `ALLOWED_ORIGINS` `CRON_SECRET` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `reverificar-documentos-pendentes` | Cron: reverifica CNPJ ou CPF pendentes do trial (SPEC 098). | cron | própria | `CRON_SECRET` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `trial-expiry-cron` | Cron: expira trials, converte quem tem cartão e manda os avisos. | cron | própria | `ALLOWED_ORIGINS` `CRON_SECRET` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |

## Plataforma (ultra admin)

| Função | O que faz | Chamada por | Login | Secrets | Teste |
| --- | --- | --- | --- | --- | --- |
| `excluir-dados-titular` | Ultra admin aprova ou recusa pedido de exclusão (LGPD art. 18 VI): aprovar apaga o dado pessoal, anonimiza e bloqueia a conta (SPEC 116). | app, aba Pedidos LGPD do ultra admin | JWT |  | sim |
| `feedback-sync` | Move o status do feedback (planejado no merge em staging, resolvido no release) a partir da linha Feedback: id do commit, chamado pelo GitHub Actions com token próprio (SPEC 145). | **sem chamador conhecido** | própria | `FEEDBACK_SYNC_TOKEN` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `log-impersonation` | Abre e encerra sessão de impersonation do ultra admin, com registro no servidor. | app | JWT |  | sim |
| `ops-agente-run` | Executa um agente de operação da Pilar (Receita, Clientes, Chefe de gabinete): fatos do banco, texto do modelo aterrado em código, ações pendentes no Ultra e resumo do dia por e-mail (SPEC 126). | app, cron | própria | `APP_URL` `CRON_SECRET` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `ops-export-funil` | Devolve à plataforma de marketing (post-automation) cadastros, ativados e pagantes por dia e UTM, sem dado pessoal, autenticada por token próprio (SPEC 128). | **sem chamador conhecido** | própria | `OPS_EXPORT_TOKEN` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `prospeccao-enriquecer` | Cron diário da prospecção (SPEC 172 fase 2): consulta o CNPJ na BrasilAPI e grava razão social, CNAE e decisor nos leads. | cron | própria | `CRON_SECRET` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `prospeccao-mapeador` | Cron semanal da prospecção (SPEC 172 fase 1): busca estabelecimentos no Google Places por cidade e segmento, dentro do teto semanal, e grava leads novos. | cron | própria | `CRON_SECRET` `GOOGLE_PLACES_API_KEY` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `release-rascunho` | Grava o rascunho das novidades de um release a partir das linhas Novidade: dos commits, chamado pelo GitHub Actions no push em main com token próprio (SPEC 152). | **sem chamador conhecido** | própria | `RELEASE_NOTAS_TOKEN` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `reuniao-analisar` | Analisa uma reunião colada no Ultra: redige dado pessoal, extrai dores, ideias e objeções com citação literal e grava só o texto redigido (SPEC 169). | app | própria | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `ultra-admin-empresas` | Gestão de empresas pelo ultra admin. | app | JWT |  | sim |
| `ultra-admin-usuarios` | Gestão de usuários pelo ultra admin. | app | JWT |  | sim |

## Integrações (Google Drive e Google Agenda)

| Função | O que faz | Chamada por | Login | Secrets | Teste |
| --- | --- | --- | --- | --- | --- |
| `autodesk` | OAuth pessoal Autodesk e navegação por projetos, pastas e arquivos. | app | própria | `APP_URL` `AUTODESK_CLIENT_ID` `AUTODESK_CLIENT_SECRET` `AUTODESK_TOKEN_KEY` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `google-calendar` | Google Agenda de cada pessoa: conecta (OAuth, escopos calendar.events e calendarlist.readonly, token cifrado), copia as reuniões de todas as agendas ligadas, cria, edita e exclui reunião (Meet e convite aos convidados) e, no cron de 5 min, ressincroniza (SPEC 164). | app, cron, pg_cron (google_agenda_cron) e retorno do OAuth do Google | própria | `CRON_SECRET` `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `google-drive` | Arquivos do projeto no Google Drive da empresa: pasta por projeto e disciplina, listar, criar pasta, envio direto ao Google, baixar e lixeira (SPEC 163). | app | JWT | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `google-drive-oauth` | Conecta e desconecta o Google Drive da empresa (OAuth, escopo drive.file, token cifrado; só admin) (SPEC 163). | app | própria | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |

## Utilitários

| Função | O que faz | Chamada por | Login | Secrets | Teste |
| --- | --- | --- | --- | --- | --- |
| `geocode-address` | Geocodifica endereço pelo Nominatim (mapa). | app | JWT |  | sim |
| `health` | Saúde do backend (banco, Asaas, Resend); usado pelo smoke de deploy e pelo monitor de produção. | monitor de produção e smoke de deploy | própria | `HEALTH_CHECK_ASAAS` `HEALTH_CHECK_RESEND` `RELEASE_SHA` `SENTRY_RELEASE` `VERCEL_GIT_COMMIT_SHA` | sim |
| `lookup-cep` | Busca CEP sem login (checkout), BrasilAPI com fallback de provedor. | app | JWT |  | sim |
| `registrar-interesse-demo` | Grava o canal de origem (UTM ou referrer) de cada clique em Agendar demonstração na landing, sem dado pessoal (SPEC 149). | app, landing (apps/marketing), por sendBeacon | própria | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` | sim |
| `turnstile-verify` | Verifica no servidor o token do Cloudflare Turnstile. | **sem chamador conhecido** | própria | `SUPABASE_SERVICE_ROLE_KEY` `SUPABASE_URL` `TURNSTILE_SECRET_KEY` | sim |

## Sem chamador conhecido

- `portal-entrega-download`
- `portal-get-projeto`
- `upload-portal-entrega`
- `send-invoice-reminder`
- `feedback-sync`
- `ops-export-funil`
- `release-rascunho`
- `turnstile-verify`
