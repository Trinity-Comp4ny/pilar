# Monitoramento externo — executor em staging

Este módulo é **observacional**. Compara metadados de arquivos em pastas vinculadas do Google Drive ou Autodesk, não lê conteúdo, não atualiza status do projeto, não marca disciplinas concluídas e não envia mensagens a clientes.

## Camadas de autorização

1. A administração precisa consentir por vínculo; no Autodesk, o titular da conexão é respeitado. Revogar impede novas leituras.
2. O banco possui lease, baseline privado, limites de itens e deduplicação.
3. O agendamento `projeto-monitoramento-stage` roda a cada 15 minutos **apenas no projeto de staging** `rizaklgstyfrwgmdsldf`. A própria função SQL confere a URL do Vault antes de chamar a Edge Function.
4. O worker `projeto-monitoramento-cron` rejeita requisições sem CRON_SECRET e retorna 204 se `PROJETO_MONITORAMENTO_ENABLED` não é `true`. A migração não altera a flag.
5. Se nenhum vínculo está consentido, o SQL não invoca a Edge Function. Sem consentimento, não há monitoramento.

## Homologação e ativação segura

- Verificar que a migration do agendamento foi aplicada em staging e que `cron.job` contém `projeto-monitoramento-stage` ativo.
- Confirmar que os segredos Vault `app_supabase_url` e `app_cron_secret` existem, sem revelar valores. O segredo Edge `CRON_SECRET` precisa corresponder ao do Vault.
- No app de staging, autorizar uma pasta fictícia de teste; verificar primeiro que o worker com flag desligada não cria eventos.
- Habilitar `PROJETO_MONITORAMENTO_ENABLED=true` **somente no projeto de staging** após verificar autenticação e isolamento. Não copiar a flag para produção.
- Validar baseline inicial silencioso, segunda alteração controlada, revogação, perda de escopo, duplicidade e isolamento de empresa.
- `proxima_execucao` dos vínculos atualmente é de 6 horas após sucesso e 1 hora após erro; o cron de 15 minutos é apenas a frequência de verificação da fila, não a periodicidade efetiva de leitura do mesmo vínculo.

Nenhum monitoramento é habilitado automaticamente. O histórico de alertas permanece na Central de Pendências, submetido à revisão humana.
