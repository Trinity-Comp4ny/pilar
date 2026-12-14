# Atendimento bidirecional

Reutilizar feature_suggestions como origem dos chamados, preservando status_interno, Sentry, prints e feedback-sync. O estado de atendimento é independente do desenvolvimento.

## Contrato

- Mensagens append-only vinculadas ao feedback, com autor autenticado, data do servidor e visibilidade pública ou interna.
- Ultra admin autenticado com o controle MFA existente pode responder e escrever notas internas. Cliente lê e responde somente aos próprios chamados, enquanto vinculado à empresa original. Nenhuma nota interna deve sair por email ou aparecer ao cliente.
- Estados de atendimento: novo, em atendimento, aguardando cliente, aguardando Pilar, resolvido e encerrado. Não modificar status_interno por resposta.
- Notificar respostas públicas via sino e Resend, sem conteúdo sensível no assunto. Idempotência por ID da mensagem. Notas internas nunca notificam o cliente.
- WhatsApp permanece manual, número oficial +55 (14) 99878-1100. Não importar conversas sem API oficial.

## Critérios de aceitação

1. Autor A não lê nem escreve no chamado de B, inclusive se ambos pertencem ao mesmo escritório.
2. Autor não consegue forjar autor administrativo, nota interna ou horário.
3. Ultra admin sem MFA não lê notas internas nem envia resposta administrativa.
4. Histórico preserva mensagens e feedbacks antigos. O fluxo de fechamento por PR continua funcionando.
5. Cliente consegue acompanhar e responder; erro de gravação preserva o rascunho.
6. Notificações não duplicam por retry e não expõem notas internas.
7. Testar RLS com dois usuários e um ultra admin em ambiente isolado antes de publicar.

## Como está no banco (`20261237000000_chamados_conversas.sql`)

- Chamado: `feature_suggestions` ganhou `protocolo` (`CH-AAAA-000001`), `categoria`, `status_atendimento`,
  `prioridade`, `responsavel_id`, `origem`, `primeira_resposta_em`, `ultima_interacao_em` e `resolvido_em`.
  `tipo` e `status_interno` não mudaram.
- Conversa: `feature_suggestion_mensagens`. Escrita só pela RPC `chamado_responder`; o autor, o papel e o
  horário vêm do servidor. `client_msg_id` evita mensagem duplicada no retry.
- Status automático: resposta do cliente vira `aguardando_pilar` (e reabre um resolvido); resposta pública da
  Pilar vira `aguardando_cliente`; nota interna não muda nada. Chamado `encerrado` não aceita cliente.
- Triagem (status, prioridade, responsável, categoria): `UPDATE` direto pelo ultra admin.
- Anexos: até 5, no bucket privado `feedback-prints`, na pasta de quem envia; leitura por URL assinada.
- Aviso: só no sino, sem o conteúdo. Tipos `chamado_resposta` (link `/meus-chamados?chamado=<id>`) e
  `chamado_resposta_cliente` (link `/ultra-admin?tab=feedback&chamado=<id>`). `notificado_em` fica
  reservado para o envio por Resend.
