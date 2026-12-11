# Inventário de Selects / dropdowns — S3

Levantamento em `staging` por busca no GitHub (2026-12-10), por `from "@/components/ui/select"`.
Total: **110 arquivos** importam `ui/select` — **102 de produção** e **8 de teste/auxiliar**
(`LancarHorasDialog.test`, `Timesheet.test`, `filtros.test`, `OrigemField.test`,
`Relatorios.test`, `CategoriaManager.test`, `DisciplinasEditor.test`,
`financeiro/testing/nativeSelect.tsx`).

Regra (R14, SKILL.md §3): poucas opções (≤ 5) → rádio/chips visíveis com uma
pergunta clara; multi-select (responsáveis, tags) → chips; dropdown só para
listas longas (pessoas, projetos, clientes, fornecedores). Reagrupar os
formulários em blocos de decisão com títulos.

## Classificados e migrados neste lote (PR2)

| Arquivo                                         | Campo                          | Opções                            | Decisão                                              |
| ----------------------------------------------- | ------------------------------ | --------------------------------- | ---------------------------------------------------- |
| `src/pages/obras/components/ObraFormDialog.tsx` | status da obra                 | 4 (`STATUS_OBRA_OPCOES`)          | → `EscolhaChips` ("Em que fase está a obra?")        |
| `src/pages/obras/components/ObraFormDialog.tsx` | modelo_cobranca                | 2 (Administração / Preço fechado) | → `EscolhaChips` ("Como é a cobrança?")              |
| `src/pages/obras/components/ObraFormDialog.tsx` | responsavel_id                 | lista de pessoas (longa)          | **fica dropdown**                                    |
| `src/pages/obras/components/ObraFormDialog.tsx` | projeto_id, cliente_id, fluxo  | listas longas                     | **ficam dropdown**                                   |
| `src/pages/obras/components/RdoFormDialog.tsx`  | clima                          | 5 (4 + "Não informado")           | → `EscolhaChips` ("Como estava o clima?")            |
| `src/pages/obras/components/RdoFormDialog.tsx`  | condicao_trabalho              | 4 (3 + "Não informado")           | → `EscolhaChips` ("Como foi o trabalho?")            |
| `src/pages/obras/components/RdoFormDialog.tsx`  | resultado por tarefa           | 3, em linhas densas               | **fica dropdown** (linha de tabela, não campo solto) |
| `src/pages/obras/components/RdoFormDialog.tsx`  | serviço, fornecedor, visitante | listas longas                     | **ficam dropdown**                                   |

Blocos de decisão com títulos criados neste lote: ObraFormDialog — Situação,
Cobrança, Localização, Vínculos, Prazos; RdoFormDialog — O dia, Condições do
dia (as seções Tarefas/Equipes/Impedimentos/Visitas/Fotos já tinham título).

## Lote 3 — Projetos (P2-A)

| Arquivo (`src/pages/projetos/`)                                                                                                     | Campo                              | Opções            | Decisão                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------ |
| `components/DisciplinaDetailDialog.tsx`                                                                                             | prioridade                         | 3                 | → `EscolhaChips`                                                                                             |
| `components/DisciplinasSection.tsx`                                                                                                 | prioridade da nova disciplina      | 3                 | → `EscolhaChips`                                                                                             |
| `components/DisciplinaDetailDialog.tsx`                                                                                             | status                             | 5                 | **fica dropdown** (linha de ações, com opções travadas e explicação por opção, que o `EscolhaChips` não tem) |
| `components/DisciplinaDetailDialog.tsx`                                                                                             | disciplina                         | catálogo (longa)  | **fica dropdown**                                                                                            |
| `components/DisciplinasSection.tsx`                                                                                                 | fluxo, disciplina, responsável (2) | listas longas     | **ficam dropdown**                                                                                           |
| `components/ProjectDetailDialog.tsx`                                                                                                | disciplina, responsável            | listas longas     | **ficam dropdown**                                                                                           |
| `components/ProjectDetailDialog.tsx`                                                                                                | ordenação das disciplinas          | barra de ações    | **fica dropdown** (não é campo de formulário)                                                                |
| `components/ProjetoFormDialog.tsx`                                                                                                  | template, cliente, UF              | listas longas     | **ficam dropdown**                                                                                           |
| `components/EstadoSelectItems.tsx`                                                                                                  | itens de UF                        | 27                | **fica dropdown**                                                                                            |
| `components/DisciplinaEtapaCampo.tsx`                                                                                               | etapa                              | lista dinâmica    | **fica dropdown**                                                                                            |
| `components/AplicarFluxoDialog.tsx`                                                                                                 | fluxo                              | lista longa       | **fica dropdown**                                                                                            |
| `components/QuickAddCard.tsx`                                                                                                       | cliente                            | lista longa       | **fica dropdown**                                                                                            |
| `components/KanbanBoard.tsx`                                                                                                        | "Conta como"                       | 6                 | **fica dropdown** (mais de 5)                                                                                |
| `components/ProjetoDetailHeader.tsx`                                                                                                | status e prioridade                | selo no cabeçalho | **fica dropdown** (linha densa)                                                                              |
| `components/DisciplinaNovaLinha.tsx`                                                                                                | disciplina, responsável            | linha de tabela   | **fica dropdown**                                                                                            |
| `components/DisciplinaStatusSelect.tsx`, `DisciplinaStatusCelula.tsx`                                                               | status                             | linha densa       | **fica dropdown**                                                                                            |
| `components/DisciplinasTableView.tsx`                                                                                               | prioridade                         | célula de tabela  | **fica dropdown**                                                                                            |
| `components/PagamentosTab.tsx`, `ProjetoTarefasTab.tsx`, `ProjetoHistoricoTab.tsx`, `DisciplinasTab.tsx`, `CronogramaControles.tsx` | filtros                            | barra de filtro   | **ficam dropdown** (não são campos de formulário)                                                            |
| `fluxos/FluxoEditor.tsx`                                                                                                            | adicionar disciplina (2)           | catálogo (longa)  | **ficam dropdown**                                                                                           |

`PrioridadeSelect.tsx` já usa chips (PR #1209). `FluxoDisciplinasDialog.tsx`,
citado na lista antiga, não existe mais. `PlacaSelect` não foi tocado (é
compartilhado com obras e mapa). Com este lote, os `Select` de Projetos estão
todos classificados.

## Lote 3 — Obras e Financeiro (P2-B)

Migrados para `EscolhaChips`, com o rótulo em forma de pergunta:

| Arquivo (`src/pages/`)                                | Campo                | Opções |
| ----------------------------------------------------- | -------------------- | ------ |
| `obras/estimativa/escopo/ServicoDialog.tsx`           | origem da quantidade | 5      |
| `obras/components/CotacaoConvites.tsx`                | validade do link     | 4      |
| `obras/components/LancamentoContaDialog.tsx`          | pago com             | 2      |
| `obras/components/MaterialMovDialog.tsx`              | tipo de movimento    | 2      |
| `financeiro/components/CartaoFormDialog.tsx`          | tipo de cartão       | 2      |
| `financeiro/components/TransferenciaFormDialog.tsx`   | status               | 2      |
| `financeiro/components/ImportarLancamentosDialog.tsx` | tipo de documento    | 3      |

Ficam dropdown:

| Arquivo (`src/pages/`)                                                                                                                                        | Campo                                                        | Motivo                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------- |
| `obras/components/LancamentoContaDialog.tsx`                                                                                                                  | fase/etapa, fornecedor                                       | listas longas                       |
| `obras/components/MaterialMovDialog.tsx`                                                                                                                      | material, etapa                                              | listas longas                       |
| `obras/components/CotacaoConvites.tsx`                                                                                                                        | fornecedor                                                   | lista longa                         |
| `obras/components/CotacaoFormDialog.tsx`, `CotacaoDetailDialog.tsx`                                                                                           | etapa, fornecedor                                            | listas longas                       |
| `obras/components/AplicarFluxoObraDialog.tsx`, `PreencherOrcadoDialog.tsx`                                                                                    | fluxo, estimativa                                            | listas longas                       |
| `obras/components/FluxosObraDialog.tsx`, `cronograma/CronogramaListaPartes.tsx`                                                                               | prestador                                                    | lista longa, em linha densa         |
| `obras/components/ExtratoFiltros.tsx`, `PlantaViewer.tsx`                                                                                                     | fornecedor, pavimento                                        | barra de filtro, lista dinâmica     |
| `obras/estimativa/Passos.tsx`, `escopo/EstimativaEscopo.tsx`                                                                                                  | UF                                                           | 27 opções                           |
| `financeiro/components/LancamentoFormDialog.tsx`                                                                                                              | forma de pagamento                                           | 6 opções (decidido no PR #1209)     |
| `financeiro/components/LancamentoFormDialog.tsx`                                                                                                              | cliente, fornecedor, projeto, cartão, conta, centro de custo | listas longas                       |
| `financeiro/components/ImportarLancamentosDialog.tsx`                                                                                                         | aba da planilha, conta, projeto, categoria por linha         | listas dinâmicas ou linha de tabela |
| `financeiro/components/CartaoFormDialog.tsx`, `FaturaPagamentoDialog.tsx`, `TransferenciaFormDialog.tsx`, `RegistrarPagamento.tsx`, `GrupoParcelaActions.tsx` | conta                                                        | lista longa                         |
| `financeiro/components/CategoriaManager.tsx`                                                                                                                  | categoria                                                    | lista longa                         |
| `financeiro/tabs/folha-pagamento/components/AdicionaisFolha.tsx`                                                                                              | projeto                                                      | lista longa                         |

`RdoFormDialog.tsx` e `ObraFormDialog.tsx` já tinham sido tratados no lote 2.

## Lote 3 — Leads, clientes, pessoas, campo e escritório (P2-C)

Migrados para `EscolhaChips`:

| Arquivo (`src/`)                               | Campo               | Opções |
| ---------------------------------------------- | ------------------- | ------ |
| `pages/campo/CampoRegistrarDia.tsx`            | tipo de impedimento | 5      |
| `components/tarefas/TarefaDialog.tsx`          | prioridade          | 3      |
| `components/portal/EntregaFormDialog.tsx`      | tipo de entrega     | 3      |
| `pages/metas/components/MetaFormDialog.tsx`    | unidade             | 3      |
| `pages/metas/components/MetaFormDialog.tsx`    | período             | 4      |
| `pages/company/components/CompanyDataTab.tsx`  | situação da empresa | 3      |
| `pages/company/components/CompanyUsersTab.tsx` | função do convite   | 2      |
| `pages/company/components/CompanyDialogs.tsx`  | função do usuário   | 2      |

Ficam dropdown:

| Arquivo (`src/`)                                                                                                                            | Campo                                         | Motivo                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `pages/leads/components/LeadFormDialog.tsx`                                                                                                 | responsável, origem (`OrigemField`, 8 opções) | lista longa (lote 2)                                                                                      |
| `pages/leads/components/NovaEtapaInline.tsx`                                                                                                | tipo da etapa                                 | 6 opções                                                                                                  |
| `pages/clientes/ClienteFormDialog.tsx`, `pages/pessoas/components/PessoaFormDialog.tsx`                                                     | tipo da conta bancária                        | linha densa de 4 colunas (lote 2)                                                                         |
| `pages/pessoas/components/PessoaAcessoSecao.tsx`                                                                                            | conta de login                                | lista longa                                                                                               |
| `pages/campo/CampoRegistrarDia.tsx`                                                                                                         | resultado por tarefa; fornecedor (2)          | linha densa; lista longa                                                                                  |
| `pages/propostas/components/TemplatesManager.tsx`                                                                                           | tipo do template                              | uma única opção hoje; chip sozinho não é escolha                                                          |
| `pages/propostas/components/DisciplinasEditor.tsx`, `CalculadoraMargem.tsx`, `GerarPropostaDialog.tsx`                                      | disciplina, meio de recebimento, template     | catálogo ou lista dinâmica                                                                                |
| `pages/propostas/index.tsx`                                                                                                                 | filtros; lead e cliente                       | barra de filtro; listas longas                                                                            |
| `pages/chat/*` (8 arquivos)                                                                                                                 | todos                                         | card compacto dentro da conversa, com os campos pré-preenchidos para conferência; filtros e listas longas |
| `pages/metas/components/MetaFormDialog.tsx`                                                                                                 | para quem, o que medir, área (8 opções)       | listas longas                                                                                             |
| `pages/metas/tabs/MetasDashboard.tsx`, `pages/Timesheet.tsx`, `pages/relatorios/RelatoriosRentabilidade.tsx`, `pages/fornecedores/[id].tsx` | filtros                                       | barra de filtro                                                                                           |
| `pages/Relatorios.tsx`                                                                                                                      | tipo de relatório, filtros                    | seletor compacto de tela estreita (o desktop usa cards); filtros                                          |
| `pages/meu-trabalho/components/ReuniaoDialog.tsx`                                                                                           | agenda, aviso (7 opções)                      | lista dinâmica; mais de 5                                                                                 |
| `pages/meu-trabalho/components/NovaTarefaNoDia.tsx`                                                                                         | responsável, projeto                          | listas longas                                                                                             |
| `components/settings/panels/IntegracoesPanel.tsx`                                                                                           | compartilhamento da agenda, aviso             | ajuste que grava na hora, com explicação por opção; mais de 5                                             |
| `components/tarefas/TarefaDialog.tsx`                                                                                                       | disciplina, etapa, projeto, serviço           | listas dinâmicas                                                                                          |
| `components/portal/EntregaFormDialog.tsx`                                                                                                   | etapa                                         | lista dinâmica                                                                                            |
| `components/LancarHorasDialog.tsx`, `pages/fornecedores/ReconciliarDialog.tsx`                                                              | fase, fornecedor                              | lista dinâmica; linha densa                                                                               |

## Lote 3 — Ultra admin (telas internas)

| Campo                                             | Arquivo                                               | Decisão                           |
| ------------------------------------------------- | ----------------------------------------------------- | --------------------------------- |
| Impacto da novidade (3)                           | `ultra-admin/Releases.tsx`                            | chips                             |
| Impacto do incidente (3)                          | `ultra-admin/Incidentes.tsx`                          | chips                             |
| Etapa do incidente (4)                            | `ultra-admin/Incidentes.tsx`                          | chips                             |
| Formato do comunicado (2)                         | `ultra-admin/Comunicados.tsx`                         | chips                             |
| Nível de teste (4)                                | `ultra-admin/Testes.tsx`                              | chips                             |
| Regime do CUB (2)                                 | `ultra-admin/components/CubImportacao.tsx`            | chips                             |
| Plano do escritório (3)                           | `ultra-admin/components/EmpresaDialogs.tsx`           | chips                             |
| Status do feedback (5)                            | `ultra-admin/Feedback.tsx`                            | chips                             |
| Tipo da reunião (8)                               | `ultra-admin/ReuniaoDetalhe.tsx`                      | dropdown: opções demais           |
| Módulo, escritório, plano do comunicado, mês-base | vários                                                | dropdown: lista longa ou dinâmica |
| Filtros e status em linha de tabela               | `Cerebro`, `Usuarios`, `Atividade`, `ProspeccaoLeads` | dropdown: filtro ou linha densa   |

### Não é Select de formulário

`components/placa/PlacaSelect.tsx` (4 opções, compartilhado por obra, mapa e
projeto) segue como está; se migrar, é PR próprio.
`components/filters/CalendarCaption.tsx` é o seletor de mês do calendário.

`components/ui/calendar.tsx` — o próprio componente de calendário importa o
primitivo; não migrar.

## Notas

- `EscolhaChips` (`src/components/forms/EscolhaChips.tsx`) já existia: modo
  único = `radiogroup`, `multiplo` = chips de toggle. Usar ele, não criar outro.
- Ao migrar um Select, atualizar os testes que usam `getByRole("combobox")` /
  `listbox`/`option` para `getByRole("radio", { name })` — ver
  `RdoFormDialog.secoes.test.tsx` (clima/condição) como exemplo.
- Não migrar em massa sem ler cada formulário: o número de opções e o contexto
  (linha densa de tabela vs. campo solto) decidem chips vs. dropdown.
