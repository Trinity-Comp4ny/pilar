# Pilar MCP — evidências e critérios de homologação (22/12/2026)

**Ambiente:** apenas staging `rizaklgstyfrwgmdsldf`. **Não** habilitar produção, alterar permissões para contornar bloqueios, usar tokens reais de clientes ou tratar teste sintético como OAuth real.

## Observações verificadas

| Camada | Evidência | Limite da conclusão |
|---|---|---|
| Banco | RPCs `mcp_projetos_preparar_chat` e `mcp_projetos_revisar` existem em staging com autorização `authenticated` prevista | A existência da RPC não confirma que o Claude consegue chamá-la ou que houve aprovação |
| MCP | Catálogo tem seis ferramentas de domínio originais, duas de consulta a tarefas e disciplinas, e `consultar_capacidades`; preparação financeira/projeto é condicionada | As ferramentas de preparação não aparecem sem flag, sessão OAuth e grant específico |
| Monitoramento externo | `cron.job` tem `projeto-monitoramento-stage`, ativo, intervalo `*/15 * * * *` | Em 22/12/2026 a consulta de monitoramentos consentidos retornou **zero**; sem opt-in e flag do worker não há leitura. Cada vínculo mantém política própria de 6h após sucesso / 1h após erro |
| Segurança | Políticas de execução de projetos e financeiro são restritas a cenários autorizados; auditoria MCP tem restrição de inserção direta, após #1350 | Testes pgTAP em banco local não são equivalentes ao teste de dois escritórios OAuth reais |
| Interface | Central de operações, consentimento por app e coordenação técnica foram integrados em staging (#1317, #1335) | É necessário conferir o fluxo com a sessão humana no navegador |
| Claude OAuth | Logs de 22/12 14:17 UTC: POST 401 mesmo com JWT OAuth emitido ~14:17 UTC e expiração ~15:17 UTC; `/oauth/token` 200; nenhum `/auth/v1/user` na janela | Forte evidência de falha local de autenticação; correção de `getUser(jwt)` em #1352 precisa ser implantada e retestada |
| Gateway | POST 503 do cliente `Claude-User` em 14:17:22 UTC, ~160s, `served_by=base/server`, sem `deployment_id` | Um timeout da infraestrutura não pode ser considerado resolvido apenas por mudança no código da Edge |

A raiz dos 401 foi identificada no código: o handler `mcp` cria `SupabaseClient` sem sessão Auth persistida, mas chamava `auth.getUser()` sem argumento. O conserto passa explicitamente o JWT recebido em `Authorization: Bearer` para `auth.getUser(jwt)`, **mantendo** a verificação remota de revogação. O chatbot `ai-chat` e `authenticateUser` compartilham esse padrão e foram tratados em PR separada.

O `503` permanece uma investigação distinta: suporte deve receber a hora UTC e request ID caso se repita; nunca cole tokens ou dados pessoais no chamado. Issue: [#1348](https://github.com/Trinity-Comp4ny/pilar/issues/1348).

## Fase P0 — critérios de aceite do OAuth e status de projeto

- [ ] PR de JWT explícito (#1352) mesclada com CI/CodeQL verde e Edge implantada em **staging**.
- [ ] Conectar Claude a `https://rizaklgstyfrwgmdsldf.supabase.co/functions/v1/mcp` com conta descartável; confirmar `initialize`, `tools/list`, `consultar_capacidades` e `buscar_projetos`.
- [ ] Confirmar que conexão OAuth bem-sucedida *não* concede escrita por padrão. Ativar `MCP_PROJETOS_WRITE_ENABLED=true` **apenas em staging** quando a revisão de segurança permitir.
- [ ] Conceder consentimento granular de Projetos no app; `tools/list` deve anunciar `preparar_status_projeto` apenas à sessão/client corretos.
- [ ] Em projeto **fictício**, pedir `Em andamento → Revisão`. Antes da aprovação, status e disciplinas devem permanecer inalterados; `agent_runs` fica `pending_review`.
- [ ] Aprovar na Central de Pendências pela **sessão humana**, conferir mudança única, `reviewed_by`, `reviewed_at`, auditoria e idempotência; repetir aprovação não pode duplicar.
- [ ] Rejeitar outro pedido e garantir ausência de alteração; revogar grant e verificar que pedidos ainda pendentes perdem permissão de execução.
- [ ] Testar estado alterado concorrentemente e bloqueio de acesso, inclusive empresa suspensa, perfil sem editor e impersonação.

## Fase P0 — isolamento, revogação e Auth

- [ ] Com **duas contas descartáveis de escritórios distintos**, consultar projeto próprio e negar UUID do outro escritório; comparar a Data API direta, Storage e todas as ferramentas MCP. Uma única conta humana não comprova isolamento real entre escritórios.
- [ ] Revogar consentimento OAuth e testar access token ainda não expirado e refresh token; nenhum preparador pode funcionar após revogação.
- [ ] Avaliar troca de senha via `/auth/v1/user` com **conta descartável recuperável**, sem testar em conta real. Token OAuth não deve ganhar capacidades diretas do app.
- [ ] Distinguir 401 esperado sem Bearer, 401 por token expirado/revogado, 403 por autorização insuficiente e 503 por upstream; registrar somente tempos, códigos e IDs de requisição.

## Fase P1 — tarefas e demais alterações

A preparação de status de tarefas (PR #1343) é **outra permissão**, sem herança automática do grant de Projetos, e depende das flags `MCP_PROJETOS_WRITE_ENABLED` e `MCP_TAREFAS_WRITE_ENABLED` em staging. Status de tarefas permitidos: `a_fazer`, `fazendo`, `concluida`. Antes de anunciar a ferramenta é obrigatória a homologação do fluxo de aprovação, revogação, geração de grant e UI.

Ainda não foram publicados como ferramentas públicas de escrita MCP: alteração de disciplina, status de lead, follow-up/proposta, compras, estoque, documentos e operações de pessoas. Para cada operação, criar um **adaptador por domínio** que aceite somente IDs e campos permitidos, valide tenant, RLS/feature, estado anterior, idempotência, auditoria, consentimento e, para impacto comercial ou financeiro, aprovação humana. **Não** expor `executar_sql` ou `atualizar_qualquer_tabela`.

- [ ] Concluir CI da #1343 (Prettier, catálogo das funções e mocks de UI); não ignorar gate de build ou de segurança.
- [ ] Validar tarefa fictícia antes/depois, confirmação, rejeição e revogação.
- [ ] Implementar **disciplinas** primeiro como rascunho de mudança de status, sem inferir conclusão por arquivo do Drive/Autodesk.
- [ ] Implementar **leads e propostas** com revisão para transições de funil, proposta e mensagens a terceiros. Envio de e-mail/WhatsApp permanece sujeito a consentimento por destinatário e orçamento.
- [ ] Implantar UI de histórico, filtros e detalhe de antes/depois na Central de Operações; nunca mostrar valores financeiros sem autorização.

## Fase P1 — monitoramento Drive/Autodesk

- [ ] Escolher pasta de teste explicitamente no app, por projeto e por titular da conexão; nenhum token de cliente real ou fonte de produção.
- [ ] Confirmar primeira leitura **silenciosa**, nova versão/arquivo gerando uma única pendência, leitura parcial sem inferir exclusão, 429/rate limit com backoff e revogação que invalida lease.
- [ ] Conferir limites de páginas, metadados apenas (sem baixar PDF/imagem), baseline com hashes SHA-256, eventos idempotentes e isolamento por empresa.
- [ ] Habilitar `PROJETO_MONITORAMENTO_ENABLED=true` somente em staging **após** confirmar a autenticação do cron e consentimento de teste. A migration do cron por si não habilita worker nem opt-in.
- [ ] Verificar que evento apenas solicita revisão humana; não marca disciplina ou obra concluída automaticamente.

## Fase P2 — visão operacional e qualidade da UI

- [x] Interface base de serviços/visão Hoje/coordenação técnica/controle documental incorporada em staging via PR #1335.
- [ ] Homologar telas desktop e mobile com usuário de teste, sem dados reais, nos fluxos consentir/revogar, preparar/aprovar/rejeitar, histórico e falha de conexão.
- [ ] Confirmar que a Central registra cada mudança com vínculo a projeto, app, responsável, data e origem, sem expor segredos ou conteúdo de arquivos.

## Critério de encerramento

A fase **só** pode ser marcada concluída com evidência de:
1. PR mesclada e CI verde;
2. migration/Edge efetivamente presente em staging;
3. ao menos um fluxo autenticado real ou, quando não executável, indicação explícita de *não homologado*;
4. teste negativo de autorização e revogação;
5. nenhuma expansão silenciosa para produção.

**Não declarar homologação concluída com apenas mocks, logs de HTTP 200 ou migrations aplicadas.**
