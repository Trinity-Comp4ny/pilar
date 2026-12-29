# Capacidades MCP da Pilar — estado atual em staging

> Matriz atualizada no código em 22/12/2026. **Não equivale a homologação OAuth ponta a ponta**. Status de produção não decorre deste documento. Para diagnosticar em um cliente MCP, chame `consultar_capacidades`; o resultado depende da identidade, escritórios, consentimentos e flags.

## O que o conector expõe

| Ferramenta MCP                   | Tipo                     | Disponibilidade                                                                                                                                                                                            | Limites                                                                                                                                                              |
| -------------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `buscar_projetos`                | Leitura                  | Após OAuth válido, subject e acesso à empresa                                                                                                                                                              | Busca por nome/código/status, no máximo 50 registros por chamada                                                                                                     |
| `detalhar_projeto`               | Leitura                  | Conforme RLS da empresa e permissões financeiras do usuário                                                                                                                                                | Disciplinas, escopo e financeiro condicionado; não é exportação completa                                                                                             |
| `buscar_propostas`               | Leitura                  | Conforme RLS                                                                                                                                                                                               | Lista com filtros e limite de paginação                                                                                                                              |
| `buscar_leads`                   | Leitura                  | Conforme RLS                                                                                                                                                                                               | Lista com filtros e limite de paginação                                                                                                                              |
| `buscar_clientes`                | Leitura                  | Conforme RLS                                                                                                                                                                                               | Lista com filtros e limite de paginação                                                                                                                              |
| `resumo_financeiro`              | Leitura                  | Somente quando há acesso autorizado aos valores                                                                                                                                                            | Período limitado, valores protegidos                                                                                                                                 |
| `buscar_tarefas_projeto`         | Leitura                  | UUID de um projeto visível na `projetos_safe` e RLS de tarefas                                                                                                                                             | Status, título, prazo e prioridade; até 50 por chamada, sem comentários nem pessoas                                                                                  |
| `buscar_disciplinas_projeto`     | Leitura                  | UUID de um projeto visível na `projetos_safe` e RLS de disciplinas                                                                                                                                         | Status e datas; até 50 por chamada, sem custos nem horas                                                                                                             |
| `listar_dados_disponiveis`       | Leitura                  | Após OAuth válido                                                                                                                                                                                          | Fontes e campos que `consultar_dados` aceita (SPEC 213)                                                                                                              |
| `consultar_dados`                | Leitura                  | Conforme RLS, módulo e permissão financeira                                                                                                                                                                | Conta, soma, filtra, agrupa e lista até 50 registros; aponta lacunas; sem salário e folha                                                                            |
| `consultar_capacidades`          | Leitura                  | Após OAuth válido                                                                                                                                                                                          | Informa `disponivel`, `ambiente_desativado`, `sessao_oauth_necessaria`, `autorizacao_necessaria` ou `escritorio_bloqueado` para domínios de escrita                  |
| `preparar_status_projeto`        | Preparação, sem execução | **Apenas staging**, flag `MCP_PROJETOS_WRITE_ENABLED=true`, OAuth e sessão externa verificadas, consentimento granular de projetos, direitos de edição, projeto ativo                                      | Estados de destino: `Planejamento`, `Em andamento`, `Execução`, `Revisão`; UUID do projeto e chave de idempotência. Não conclui, cancela, pausa ou edita disciplinas |
| `preparar_status_tarefa`         | Preparação, sem execução | **Apenas staging**, flags `MCP_PROJETOS_WRITE_ENABLED=true` e `MCP_TAREFAS_WRITE_ENABLED=true`, consentimento de Projetos **e** novo consentimento de Tarefas, sessão externa válida e permissão de gestão | Aceita `a_fazer`, `fazendo`, `concluida` por UUID de tarefa vinculada a projeto ativo; aprovação humana e auditoria obrigatórias, nunca altera diretamente pelo MCP  |
| `preparar_lancamento_financeiro` | Preparação, sem execução | **Apenas staging**, flag `MCP_FINANCEIRO_WRITE_ENABLED=true`, consentimento financeiro e permissões                                                                                                        | Solicita receita/despesa para revisão humana; não paga, não baixa, não envia dinheiro                                                                                |

O catálogo `tools/list` pode omitir as duas ferramentas de preparação quando o ambiente/usuário não passa nos gates. Por isso **conectar via OAuth não implica ter direito de escrita**.

## Fluxo confirmado no código

1. Claude/ChatGPT chama `consultar_capacidades`, depois `buscar_projetos` para localizar o UUID exato.
2. Aplicativo externo pode solicitar `preparar_status_projeto` somente após o consentimento explícito da conexão em **Configurações → Integrações → Aplicativos de IA conectados**.
3. O pedido é persistido como `agent_runs` pendente, sem mudar `projetos.status` no ato.
4. Uma sessão **humana do administrador** revisa e aprova/rejeita na **Central Agentes → Pendências → Projetos**; o banco revalida tenant, permissão e estado anterior em transação.
5. O chatbot da Pilar prepara o **mesmo tipo de operação** por `mcp_projetos_preparar_chat`, com a mesma etapa final de revisão. Essa chamada vem de sessão humana, não de token OAuth externo.

## O que ainda NÃO é oferecido pela API MCP pública

Não há ferramentas públicas do conector para criar/editar/apagar: projetos (exceto a **preparação de status ativo** acima), tarefas (exceto a **preparação de status** opt-in e revisão), disciplinas, cronogramas, marcos, propostas, leads, clientes, documentos, notas, medições, compras, estoque, pessoas, folha de pagamento ou configurações. As novas ferramentas de tarefas e disciplinas são **exclusivamente de consulta**. Também não há pagamentos, baixas, movimentação bancária, disparos a fornecedores ou contratos pelo MCP.

Algumas dessas ações já existem na interface humana ou no **chat interno** e por isso não devem ser confundidas com ferramentas MCP publicadas. Não assumir que o MCP pode executá-las indiretamente; implementar um adaptador seguro por operação, com RLS/tenancy, idempotência, auditoria e política de aprovação antes de anunciar `tools/list`.

## Classificação recomendada para expansão

| Risco                         | Exemplos                                                                                          | Política alvo                                                                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Consulta                      | Projetos, relatórios, listas, status                                                              | Disponibilizar diretamente somente com as permissões já existentes                                                                          |
| Reversível e de baixo impacto | Atualizar tarefa, data de prazo simples, nota interna                                             | Consentimento explícito por domínio, execução com revalidação, histórico e desfazer; aprovação configurável por empresa                     |
| Impacto operacional           | Estado de projeto, disciplina, proposta, compra, orçamento                                        | Preparação + revisão na Central de Operações, com alterações antes/depois                                                                   |
| Sensível ou externo           | Dinheiro, folha, documento contratual, e-mail/WhatsApp para terceiro, cancelamentos irreversíveis | Preparação + aprovação humana obrigatória com revisão detalhada; controles específicos por ação. Nunca conceder via OAuth de forma genérica |

Não construir ferramenta `executar_sql` ou `atualizar_qualquer_tabela` para contornar a limitação do conector: isso quebraria limites por módulo, auditoria, política de negócio e isolamento entre escritórios.

## Homologação ainda obrigatória

- Verificar no staging que a flag correta está configurada **somente em staging**; não inferir seu valor pelo fato de a Edge Function estar implantada.
- Testar conexão OAuth real no Claude/ChatGPT, consultar capacidades, autorizar apenas Projetos e conferir que só a preparação de projetos foi liberada.
- Preparar a mudança de **um projeto fictício** de `Em andamento` para `Revisão`; verificar status inalterado até aprovação, aprovação humana pela Pilar, auditoria e revalidação contra estado concorrente.
- Revogar o consentimento e o grant e validar que novas preparações são negadas, inclusive com access token pré-existente.
- Validar cross-tenant com **duas identidades descartáveis de teste** em escritórios diferentes. Uma única conta basta para teste funcional, não para afirmar isolamento externo de ponta a ponta.
- Repetir para o financeiro sem realizar pagamentos e sem tocar em informações reais. Não ativar produção sem release separado e revisão de segurança.

### Fontes no repositório

`supabase/functions/mcp/ferramentas.ts`, `capacidades.ts`, `ferramenta-projeto-status.ts`, `ferramenta-financeira.ts`, `index.ts`, `supabase/functions/ai-chat/atualizar.ts`, `docs/operations/MCP_HOMOLOGACAO_STAGING.md` e as migrations `20261251000000` / `20261256000000`.

## Status de tarefas — incremento com gate separado

A preparação de tarefas **não é liberada** só por autorizar Projetos; o administrador habilita Tarefas de forma independente em Apps conectados. Revogar ou reautorizar Projetos invalida o grant de Tarefas anterior, evitando restauração acidental. O servidor só anuncia a ferramenta com o gate staging, a flag dedicada e permissão vigente. Na Central de Pendências, o administrador responsável vê o status anterior e proposto, confirma ou rejeita. O banco revalida empresa, titular da sessão, consentimento, geração da autorização, status e `updated_at` da tarefa. A mudança não altera automaticamente projeto/disciplinas.

A homologação autenticada com token externo, conta de segundo escritório e revogação em execução real ainda são exigências antes da ativação da flag. Nenhuma alteração financeira/terceiros é autorizada por este incremento.

**Validacao do incremento:** o arquivo de migration de Tarefas deve usar versao distinta das migrations ja aplicadas; CI local/pgTAP, CodeQL e revisao humana continuam obrigatorios. O workflow temporario de formatacao nao integra esta PR.

## Criar e editar tarefa

`preparar_nova_tarefa` e `preparar_edicao_tarefa` mexem em título, prazo e um responsável, uma tarefa por vez, com a mesma autorização de Tarefas. Só aplicam depois de `confirmar_mudanca` (tipo `edicao_tarefa`), contam no limite de 5 e podem ser desfeitas na Pilar enquanto a tarefa não mudar. Acima do limite não há aprovação na Pilar: nada muda e o usuário tenta depois.

## Criar lead e mudar etapa

`preparar_novo_lead` e `preparar_etapa_lead` usam uma autorização própria (Leads), independente de Projetos, e a mesma chave de ambiente de Projetos (só staging). Aplicam depois de `confirmar_mudanca` (tipo `lead`), contam no limite de 5 e podem ser desfeitas na Pilar enquanto o lead não mudar. Ganho, Perdido e valor do lead continuam só na Pilar.

## Cadastros do dia a dia

`preparar_cadastro` e `buscar_cadastro` cobrem clientes, propostas (rascunho, edição e registro de retorno), disciplinas, obras e compras (cotação, material, movimento, diário, impedimento), documentos e pessoas (cargo, telefone, carga semanal). Cada domínio tem a própria autorização. A gravação roda com o papel do usuário, então o RLS da tela vale. Aplica depois de `confirmar_mudanca` (tipo `cadastro`), conta no limite de 5 e pode ser desfeita na Pilar enquanto o registro não mudar. Ficam só na Pilar: preço e valor, envio e aceite de proposta, dados pessoais e de folha, exclusão e o que o cliente enxerga.

## Confirmação pelo próprio aplicativo (MCP 2026-07-28)

Onde a escrita de projetos está ligada, o conector também atende à versão 2026-07-28. Se o aplicativo declara `elicitation`, `confirmar_mudanca` pede o "sim" direto ao usuário, numa pergunta que o aplicativo desenha, e aplica o que ele responder. Aplicativo que não declara segue como antes: a resposta chega pelo modelo, limitada a 5 mudanças e com desfazer na Pilar. O servidor não consegue provar que uma pessoa tocou no botão; confia no aplicativo, não no modelo.

A homologar no Claude (web, desktop e celular): se a pergunta aparece, o sim, o não e fechar sem responder.
