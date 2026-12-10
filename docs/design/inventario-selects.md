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

## Pendente — classificar por formulário (não verificado campo a campo)

Cada arquivo abaixo precisa de leitura do formulário antes de trocar: contar
as opções de cada Select, decidir chips vs. dropdown e agrupar em blocos.
Ordem sugerida: os formulários de cadastro mais usados primeiro
(ProjetoFormDialog, LeadFormDialog, LancamentoFormDialog, PessoaFormDialog,
ClienteFormDialog), depois os demais.

### Propostas (5)

`TemplatesManager.tsx`, `DisciplinasEditor.tsx`, `CalculadoraMargem.tsx`,
`GerarPropostaDialog.tsx`, `index.tsx`.

### Leads, clientes, pessoas, campo (6)

`leads/components/LeadFormDialog.tsx`, `leads/components/NovaEtapaInline.tsx`,
`clientes/ClienteFormDialog.tsx`, `pessoas/components/PessoaAcessoSecao.tsx`,
`pessoas/components/PessoaFormDialog.tsx`, `campo/CampoRegistrarDia.tsx`.

### Chat / confirmações (8)

`chat/index.tsx`, `chat/AcaoCard.tsx`, `chat/CartaoCard.tsx`,
`chat/AditivoCard.tsx`, `chat/LancamentoCard.tsx`,
`chat/SimpleEntityCard.tsx`, `chat/LeadConfirmationCard.tsx`,
`chat/ProjetoConfirmationCard.tsx`.

### Ultra-admin (12)

`ultra-admin/Cerebro.tsx`, `ultra-admin/Releases.tsx`,
`ultra-admin/Feedback.tsx`, `ultra-admin/Usuarios.tsx`,
`ultra-admin/Atividade.tsx`, `ultra-admin/Incidentes.tsx`,
`ultra-admin/Comunicados.tsx`, `ultra-admin/Testes.tsx`,
`ultra-admin/ReuniaoDetalhe.tsx`, `ultra-admin/ProspeccaoLeads.tsx`,
`ultra-admin/components/CubImportacao.tsx`,
`ultra-admin/components/EmpresaDialogs.tsx`.

### Empresa, metas, meu-trabalho, outros (16)

`company/components/CompanyDataTab.tsx`, `company/components/CompanyDialogs.tsx`,
`company/components/CompanyUsersTab.tsx`, `metas/tabs/MetasDashboard.tsx`,
`metas/components/MetaFormDialog.tsx`, `meu-trabalho/components/ReuniaoDialog.tsx`,
`meu-trabalho/components/NovaTarefaNoDia.tsx`, `pages/Timesheet.tsx`,
`pages/Relatorios.tsx`, `components/forms/OrigemField.tsx`,
`components/placa/PlacaSelect.tsx`, `components/LancarHorasDialog.tsx`,
`components/tarefas/TarefaDialog.tsx`,
`components/portal/EntregaFormDialog.tsx`,
`pages/fornecedores/ReconciliarDialog.tsx`,
`pages/relatorios/RelatoriosRentabilidade.tsx`,
`components/settings/panels/IntegracoesPanel.tsx`,
`components/filters/CalendarCaption.tsx`,
`pages/fornecedores/[id].tsx`.

### Não é Select de formulário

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
