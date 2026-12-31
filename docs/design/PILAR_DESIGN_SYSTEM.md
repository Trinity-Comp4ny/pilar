# Pilar Design System

Base de conhecimento única da interface da Pilar. É o contrato visual do produto: o que existe, quando usar, e o que é proibido. Serve dois leitores: você (para não decidir cor de botão e largura de modal de novo) e os agentes de IA (Claude/Codex), que devem seguir este documento em vez de copiar um padrão aleatório de outra tela.

Regra de ouro: **a página decide o conteúdo e a regra de negócio. Nunca decide cor, raio, sombra, tipografia ou largura de modal.** Isso já é decidido aqui.

Identidade da marca (logotipo, tipografia, cor, linguagem de design): `brand/BRAND.md`. Relacionados: `docs/architecture/adr/0008-design-system-fonte-unica.md` (a lei), `docs/specs/003-design-system.md` (o plano de execução), `docs/design/CATALOGO_UI.md` (o diagnóstico de deriva), `docs/design/ACESSIBILIDADE.md` (o que o Axe cobre e o roteiro manual de teclado e leitor de tela), `src/styles/tokens.css` (a verdade sobre cor).

---

## 1. Como usar este documento

Antes de criar qualquer UI, faça três perguntas nesta ordem:

1. **É um problema universal?** (tabela, drag & drop, date picker, gráfico, PDF, upload) → use a biblioteca já instalada. Não traga lib nova sem ADR.
2. **É algo que se repete dentro da Pilar?** (campo de dinheiro, seletor de cliente, filtro de período, modal de formulário, badge de status) → use a **primitiva Pilar** deste catálogo. Se ela não existir e o padrão aparece 3+ vezes, promova (seção 9).
3. **É regra que diferencia o produto?** (cálculo de margem, parcelas, cronograma, conciliação, fluxo de disciplinas) → escreva você mesmo. É aqui que o seu tempo vale.

Esse funil (`lib → primitiva Pilar → domínio`) evita os dois extremos: reinventar roda e virar uma colcha de bibliotecas.

---

## 2. A lei (ADR 0008, já aceita)

Não reabra estas decisões. Elas são vinculantes:

- **Hierarquia:** token → variant do shadcn → componente compartilhado → composição na página. A página é o último elo e só compõe.
- **Variant antes de componente novo.** Precisa de um botão diferente? Adicione uma variant, não um componente.
- **Nome por papel, nunca por cor.** `variant="brand"`, `variant="destructive"`. Nunca `variant="green"`.
- **Regra dos 3 usos.** Repetiu 3 vezes? Promova extraindo a melhor implementação existente, não reescrevendo do zero.
- **Formatação centralizada** em `src/lib/format.ts` (dinheiro, data, número). Nada de `Intl.NumberFormat` solto.
- **Enforcement por lint.** A deriva é barrada no ESLint, não na sua memória (seção 8).
- **Verde é a ação primária.** `Button` sem variant já sai `brand`. Verde só como fundo com texto escuro, nunca `text-brand` como primeiro plano sobre fundo claro.

---

## 3. Cor: só token, nunca paleta crua

`src/styles/tokens.css` é a fonte única. Ele tem duas camadas: **primitives** (`--c-green-500`, paleta bruta, proibido usar direto) e **semantic** (a intenção, o que o código consome). Use sempre a segunda.

### Cantos, fonte e traço: `tema.css` (ADR 0068)

Verde, cantos, fonte, pesos e traço dos ícones se trocam só em `src/styles/tema.css`
([guia](./TEMA.md)). `Button` e `Badge` nunca levam `rounded-*`. Em `<button>` escrito à mão:
`rounded-control`; campo: `rounded-md`; contêiner: `rounded-lg`; selo: `rounded-tag`;
`rounded-full` só para círculo e barra de progresso.

### Superfície e texto

| Uso                     | Classe Tailwind                          | Token                                  |
| ----------------------- | ---------------------------------------- | -------------------------------------- |
| Fundo base da página    | `bg-surface-app`                         | `--surface-app`                        |
| Card / modal            | `bg-surface-card`                        | `--surface-card`                       |
| Hover / muted           | `bg-surface-muted`                       | `--surface-muted`                      |
| Separador               | `border-border` / `border-border-subtle` | `--border-default` / `--border-subtle` |
| Título / texto primário | `text-ink`                               | `--text-ink`                           |
| Corpo / secundário      | `text-ink-soft`                          | `--text-ink-soft`                      |
| Label / placeholder     | `text-muted-foreground`                  | `--text-muted`                         |

### Dinheiro (fill vs texto, contraste AA medido)

- Valor positivo: `text-positive-strong`. Negativo: `text-negative-strong`.
- Fundo/fill: `bg-positive`, `bg-negative`.
- Nunca colora um número neutro. Só receita/despesa/saldo colorem (ver `TONE_VALUE` em `src/lib/status.ts`).

### Tons de status (família soft/mid/strong)

Cada intenção expõe `surface-*-soft`, `border-*-soft`/`-mid`, `text-*-strong`/`-mid`/`-soft`:

| Intenção          | Superfície          | Texto forte             |
| ----------------- | ------------------- | ----------------------- |
| Sucesso           | `bg-success-soft`   | `text-success-strong`   |
| Erro/perigo       | `bg-danger-soft`    | `text-danger-strong`    |
| Info              | `bg-info-soft`      | `text-info-strong`      |
| Aviso             | `bg-warning-soft`   | `text-warning-strong`   |
| Atenção (laranja) | `bg-attention-soft` | `text-attention-strong` |
| Destaque (roxo)   | `bg-highlight-soft` | `text-highlight-strong` |

Proibido: `bg-red-100`, `text-amber-700`, `bg-blue-500` e afins em página ou componente de app. Furam o dark mode e o ajuste de contraste. O ESLint barra (seção 8). Exceção: `src/pages/landing/**` (marketing, fora do design system).

---

## 4. Catálogo de componentes (o que já existe)

Peças oficiais em uso. Use estas, não remonte à mão.

### Layout de página

- **`PilarPage`** (`src/components/PilarPage.tsx`): envelopa `PageLayout` + `PageHeader` numa peça só. Props: `title`, `breadcrumbs?`, `search?`, `primaryAction?` (gateia por `feature`), `actions?`, `tabs?`, `toolbar?`, `sidebar?`, `className?`, `containerClassName?`, `children`. **Página de lista nova usa esta, não remonta o par à mão.**
- **`PageLayout`** (`src/components/PageLayout.tsx`) / **`PageHeader`** (`src/components/PageHeader.tsx`): as peças por baixo do `PilarPage`. Use o par direto só quando a tela precisa de algo que o `PilarPage` não expõe (ex.: página de detalhe com bloco de metadados + abas — ver "Página de detalhe com abas" abaixo). Atalho `/` foca a busca do header.

### Página de detalhe com abas por entidade

Padrão em uso em `src/pages/obras/[id]/index.tsx` e `src/pages/clientes/[id]/index.tsx` (não tem componente próprio — é composição de `PageLayout`/`PageHeader` + `Tabs` do shadcn, seção 4 "Tabela" não se aplica aqui):

- `PageLayout` com `PageHeader` (título = nome da entidade, ações de editar/excluir no `children` do header).
- Bloco de metadados (status, responsável, datas) logo abaixo do header, fora das abas.
- `Tabs`/`TabsList`/`TabsTrigger`/`TabsContent` (`src/components/ui/tabs.tsx`) para as seções da entidade. Cada aba é um componente próprio em `components/<Entidade><NomeDaAba>Tab.tsx` (ex.: `ObraContaTab.tsx`), nunca inline na página.
- Aba controlada por `useState`, inicializada por `useSearchParams().get("tab")` quando a tela precisa aceitar deep-link de fora (ex.: fila de cotações pendentes → `/obras/{id}?tab=cotacoes`, spec 064). Não sincroniza de volta na URL a cada troca.
- Aba oculta quando a sub-feature está desligada para a empresa (`can("<modulo>_<subfeature>", "view")`, spec 035), não removida do código.

Página de detalhe nova com mais de uma seção segue este padrão em vez de inventar um layout de abas próprio.

### Navegação de seção, visão e filtros (SPEC 124 / ADR 0059)

Ordem vertical fixa de toda página: **header** (título, busca, ação primária) → **abas de seção** (`tabs`) → **toolbar** (`toolbar`) → conteúdo. Os três ficam no mesmo bloco sticky.

- **`SectionTabs`** (`src/components/SectionTabs.tsx`): seção da página (Financeiro: Visão geral, Lançamentos...; Admin). Barra horizontal com sublinhado `ink`, ícone e badge opcionais, setas/Home/End no teclado. Vai no slot `tabs`. **Não existe mais sidebar de página**: `SecondSidebar` foi removido. Aba filha que precisa montar a própria barra usa `PageTabs` (slot `tabs`) ou `PageToolbar` (slot `toolbar`) de `src/components/PageSlots.tsx`, que renderizam por portal no bloco sticky da página.
- **`ViewSwitcher`** (`src/components/ViewSwitcher.tsx`): troca a visão da mesma coleção (Lista/Quadro/Agenda, Tabela/Gantt/Fluxo, Diário/Mensal). Primeiro item da toolbar. Não monte segmented à mão. Quatro opções ou mais dentro de um cartão: `larguraTotalNoMobile`, para nenhuma ficar cortada no celular.
- **`FilterBar`** (`src/components/filters/FilterBar.tsx`): linha única da toolbar, rola na horizontal. `end` leva ordenar/colunas à direita. Peças: `FilterSelect` (escolha única, ganha busca acima de 8 opções), `MultiSelectFilter`, `FiltroPeriodo`, `FilterPopover` ("Filtros (n)") e `FilterClear`. Tudo `h-9 rounded-control`; filtro ativo é `bg-brand-soft text-ink` (`filterTriggerClass`). **Três filtros ou mais: `FiltrosAgrupados`** (`src/components/filters/FiltrosAgrupados.tsx`), um botão "Filtros" só; na barra aparecem apenas os que estão em uso, cada um com o próprio "x".
- **Filtro de lista mora no endereço**: `useFiltrosNaUrl` (`src/hooks/useFiltrosNaUrl.ts`), nunca `useState` solto. Abrir um item e voltar, recarregar ou mandar o link traz a tela como estava. E-mail, telefone e documento digitados na busca não vão para a URL. A trilha do cabeçalho volta com os últimos filtros e o `PageLayout` repõe a rolagem (`src/lib/voltarAoLugar.ts`).
- **Atalhos de letra**: N (ação principal do `PageHeader`), F (`FilterBar`) e E (ação "Editar") já vêm prontos; menu próprio usa `useAtalhoDeTecla`. Atalho novo entra em `src/lib/atalhosTeclado.ts`. A pessoa pode desligar no painel "?".
- **Um verde cheio por tela**: `bg-brand` é da ação principal. Estado ativo (visão, filtro, item do menu) usa `bg-brand-soft`.
- **Regra**: busca e ação primária ficam no `PageHeader`; filtros e seletor de visão na `toolbar`. Não coloque filtro em `CardHeader`, em `children` do header nem em card próprio.
- Seção de **entidade** (detalhe de Obra, Cliente, Fornecedor, Projeto) também é `SectionTabs`: no slot `tabs`, com `Tabs`/`TabsContent` só para o conteúdo (ver "Página de detalhe com abas").
- **Menu lateral da entidade** (`PainelDaPagina`, `src/components/menu/`): a página pode ocupar o painel do menu com as próprias seções; hoje o Projeto (`PainelProjeto`) e a Obra (`PainelObra`), os dois sobre `PainelDeSecoes`. Com o menu fixo (`fixo` em `PainelDaPaginaContext`) a linha de `SectionTabs` sai da página; recolhido ou no celular ela continua.
- Busca local de aba (Lançamentos, Folha, Equipe) fica na toolbar; busca da página inteira fica no header.
- **Antes e depois**: PR que muda aparência leva prints antes/depois no corpo (ver `CLAUDE.md`).

### Celular (abaixo de `md`, SPEC 134)

O celular tem casca própria, não é o desktop encolhido. O desktop não muda.

- **`BottomNav`**: pílula flutuante de vidro líquido (16 px das bordas; `.vidro-liquido` em `src/styles/vidro.css`: desfoque + saturação, borda de luz, brilho no ponto do toque), cinco itens: Início, Gestão, Projetos, Obra, Menu (ordem do dono, 12/11). O ativo é marcado por uma lente `brand` que desliza com mola entre os itens (`.vidro-lente`), com ícone e texto `ink`. O vidro fica restrito à barra: não usar em tabela, formulário ou card de dado. Some ao rolar para baixo e com o teclado aberto (`useBarraVisivel`). Agentes mora no Menu, com o contador de pendências.
- **Ações secundárias do cabeçalho**: passe por `acoes` do `PageHeader` (botões contornados no desktop, um menu "⋯" no celular). Excluir leva `perigo: true` e fica sempre no fim do menu "⋯". Botões com texto em `children` estouram a linha em 390px.
- **Ação principal**: o `primaryAction` do `PageHeader` vira o **`MobileFab`** (verde, 44 px, texto e ícone `ink`, acima da barra). Não monte botão flutuante à mão nem repita a ação no corpo da página.
- **Abas, chips e filtros numa linha só**, com altura de 34 a 36 px e cantos totalmente arredondados. O que não cabe rola para o lado; nunca quebra em duas linhas (`FiltroChips` e `FilterBar` já fazem).
- **Campos com 16 px**: `Input`, `Textarea`, `SelectTrigger` e `CommandInput` usam `text-sm max-md:text-base`: 14 px no desktop (um `text-xs` passado por quem usa continua valendo lá) e 16 px no celular. Campo de texto com menos de 16 px faz o iOS dar zoom ao tocar. Campo próprio novo segue a mesma regra; não use `text-base md:text-sm`, porque o `md:text-sm` sobrevive ao merge e desfaz o tamanho que o uso pediu.
- **Transição**: abaixo de `md` toda troca de rota anima o conteúdo (fade e subida de 8 px, 240 ms); a barra e o cabeçalho ficam parados. Movimento reduzido não anima.

### Modais

- **Qual forma usar:** página quando tem endereço, histórico ou abas; painel lateral para consulta ou ajuste rápido sem perder a lista; modal para criar com poucos campos ou confirmar; em linha para cadastro de apoio. Um modal nunca abre outro modal e nunca só pergunta "qual tipo criar?": isso é menu do botão (`primaryAction.opcoes`).
- **Painel lateral:** `<DialogContent forma="painel">` (`src/components/ui/dialog.tsx`), com a largura no `max-w-*`. No celular é o mesmo painel de baixo do modal.
- **`ConfirmDialog`** (`src/components/ConfirmDialog.tsx`): confirmação destrutiva. Props: `open`, `onOpenChange`, `onConfirm`, `title`, `description`, `itemName?`, `confirmText?`, `variant?: "default" | "destructive"`, `loading?`. **Toda exclusão passa por aqui.** Não monte `AlertDialogContent` cru. Em "Excluir", "Remover" e "Apagar" o `itemName` entra no título e o botão repete o verbo.
- **`FormDialog`** (`src/components/FormDialog.tsx`): modal de formulário padrão (largura, footer Cancelar/Salvar, `max-h-[90vh] overflow-y-auto`, estado de envio). Props em seção 5. **Modal de formulário novo usa este, só `sm`/`md`/`lg`.**
- **No celular todo `DialogContent` é um painel de baixo** (SPEC 134): ancorado embaixo, cantos superiores arredondados, alça (toque ou arraste para fechar), `max-h` de 92 dvh e safe area. De `md` para cima continua modal central. No `FormDialog` os botões ficam fixos no fim do painel. `ConfirmDialog` (`AlertDialog`) continua central. Não use `max-w-*` para "consertar" o celular: o painel já ocupa a largura toda.
- **Campo de formulário: rótulo e distância são um só.** `Label` já traz 13px, peso 500: não passar `text-xs`, `text-sm` nem caixa alta. Rótulo e campo ficam em `<div className="space-y-1.5">`. Grupo de campos ganha **`TituloSecao`** (`src/components/TituloSecao.tsx`, 14px, caixa normal), nunca um `Label` fingindo de título. Botões sempre à direita, Cancelar antes de Salvar.
- **`DialogContent` com `p-0`** é janela de layout próprio: o primitivo zera a margem em todas as larguras, e o cabeçalho, o corpo e o rodapé trazem o próprio `px-6`.
- Primitivos shadcn: `Dialog`/`DialogContent`/`DialogHeader`/`DialogFooter` em `src/components/ui/dialog.tsx`. Só monta à mão fora do `FormDialog` quando o conteúdo genuinamente não é um formulário (ex.: preview, wizard multi-step).

### Estado da tela

- **`EmptyState`** (`src/components/EmptyState.tsx`): vazio orientado à ação. Props: `icon?`, `title`, `description?`, `action?`, `children?`, `compact?`. `iconTone="brand"` troca o círculo cinza por um círculo verde com ícone `ink` (primeira ação, ex.: "+"). `compact` é uma linha de texto centralizada, para card ou lista pequena vazia (nunca um `<p>` solto alinhado à esquerda).
- **Movimento** (`src/components/motion/`, ADR 0049 e 0069): `Button loading` ou `BusyMark` para espera inline (botão, campo, linha); `Esqueleto` para dado carregando; `PageLoader` (o símbolo se erguendo em verde, só depois de 300ms) apenas para processo sem formato, como gerar PDF ou conferir acesso; `EntryVeil` para a entrada no app, no máximo 600ms. `Loader2` e `animate-spin` são proibidos, e `PageLoader` fora da lista de processos também: um teste de varredura reprova o PR.
- **Regra de carregamento (escolha em 10 segundos)**: (1) troca de rota já mostra `EsqueletoDeTela` na hora do clique: rota nova só precisa entrar em `formaDaTela.ts`; (2) dado dentro da tela, `Esqueleto forma="lista|tabela|cards|quadro|painel|detalhe|formulario|texto"` (ou `ui/skeleton` quando o desenho é próprio); (3) indicador, `KPICard loading`: nunca mostre "0" ou "R$ 0,00" enquanto carrega; (4) processo sem formato, `PageLoader`; (5) ação do usuário, `Button loading`. Peça pesada (gráficos) entra por `lazy()` + `Suspense` com `Esqueleto`.
- **Regras completas de movimento e acabamento: [MOVIMENTO.md](./MOVIMENTO.md).**
- **Microinterações prontas** (não refaça na tela): seleção que desliza (`IndicadorDeslizante`: o pai é `relative isolate` e o item ativo leva `data-ativo="true"`; já vem em `SectionTabs`, `ViewSwitcher`, `ModuleChipNav` e menu); copiar (`IconeCopiar` ou `CopiarButton`); conteúdo que substitui um esqueleto (classe `chega`); bloco que abre e fecha (`Collapsible`). Botão, caixa, chave, menu, dica, aviso e modal já se movem no primitivo.
- **`transform` no `<main>` é proibido**: ele vira referência dos filhos `fixed` e a página salta. Transição ali é só opacidade.
- **Vidro (`glass`) só no que flutua** sobre a tela: painel do menu, dica, aviso, barra do celular. Nunca em tabela, formulário ou card de dado.
- **`TableSkeleton`** / **`ui/skeleton`**: esqueleto de tabela quando o formato da lista já é conhecido.
- **`Spinner`** (`src/components/Spinner.tsx`): ritmo da marca com texto ao lado, para espera inline com legenda.

### Envio de arquivo

- **`CampoArquivo`** (`src/components/arquivo/AreaDeSoltar.tsx`): o campo de arquivo. Clique ou toque abre o seletor, arrastar faz o mesmo; prévia do escolhido com `arquivos` e `onRemover`. Não usar `<input type="file">` visível.
- **`AreaDeSoltar`** (mesmo arquivo): envolve um bloco que já tem o próprio botão de envio e aceita o arquivo arrastado. O `accept` vale também para o que é solto; limite de tamanho continua na tela.
- Ficam de fora: câmera e gravação do app de campo, botões só de ícone.

### Status

- **`StatusBadge`** (`src/components/StatusBadge.tsx`): status de domínio em ponto colorido e texto, sem fundo. Props: `domain`, `status`, `className?`. A cor vem do registry (`TONE_PONTO`), nunca por fora. Situação que não está no registry (ex.: portal do cliente): `PontoStatus`, do mesmo arquivo.
- **Registry** (`src/lib/status.ts`): fonte única. Domínios: `projeto | proposta | lead | financeiro | tipo | obra | cotacao`. Tons: `neutral | info | warning | attention | positive | danger | brand | done | highlight`. Helpers: `TONE_BADGE`, `TONE_VALUE` (cor de KPI), `TONE_COLUMN` (coluna kanban). "Pago" tem a mesma cor em Financeiro, Relatórios, Portal e detalhe de projeto.

### Quadros Kanban (SPEC 122)

- **`KanbanCard`** (`src/components/kanban/KanbanCard.tsx`): único card dos quadros de Tarefas, Projetos e Leads. Slots `eyebrow`, `tag`, `menu`, `title`, `subtitle`, `meta`, `footer`; raio, padding e posição das peças são fixos. Sem "#N" na face. Prioridade via `KanbanPriority`, etiqueta do usuário via `KanbanChip`.
- **`KanbanColumn` + `KanbanDraggable`** (`src/components/kanban/KanbanColumn.tsx`): cabeçalho, menu da coluna, minimizar, superfície de soltar e vazio ("Nada aqui"). Medidas em `kanbanLayout.ts`.
- **`KanbanMobile`** (`src/components/kanban/KanbanMobile.tsx`): o quadro abaixo de `md`. Colunas lado a lado que passam com o dedo (uma por tela, a ponta da próxima aparecendo) e uma faixa com o nome das colunas no alto. Segurar o card arrasta para outra coluna (cada card dentro de `KanbanCardToque`, `onMover` no quadro); a lateral da tela passa de coluna. O menu "Mover para" do card continua. Não empilhar colunas em acordeão no celular.
- **Ordenação** (`src/lib/kanbanSort.ts` + `KanbanSortControl`): cada quadro declara as chaves que suporta e como ler o valor; o controle e os rótulos são um só.

### Números e KPIs

- **`KPICard`** (`src/components/KPICard.tsx`): card de número grande do dashboard. Prop `density?: "default" | "compact"` (padrão `"default"`) reduz o padding para uso em faixas colapsáveis; não muda tamanho de fonte nem remove conteúdo.
- **`CollapsibleKpiSection`** (`src/components/CollapsibleKpiSection.tsx`, spec 061): envolve um bloco de `KPICard`s numa faixa que o usuário pode recolher para dar mais altura ao board/lista abaixo (padrão validado em HubSpot "Show/Hide Metrics"). Prop `storageKey` namespaced por tela (ex.: `"leads"`, `"projetos"`); o estado aberto/fechado persiste por navegador via `usePersistedOpen` (`src/hooks/usePersistedOpen.ts`). Use em toda tela com KPIs acima de um Kanban/lista. Em listagem, passe `resumo` e `comecaRecolhida`: a tela abre só com a linha de resumo. Exceção: cartões que são filtro (Lançamentos) ficam abertos.
- **`MoneyInput`** / **`NumberInput`** / **`PercentInput`** (`src/components/forms/`): inputs com máscara. Use em todo campo de dinheiro/número/percentual, nunca `<Input>` cru com parse à mão.

### Botão e badge (variants, não className)

- **`Button`** (`src/components/ui/button.tsx`): sem variant = `brand` (verde, ação primária). Outras: `outline`, `ghost`, `destructive`, `secondary`. **Nunca** `<Button className="bg-brand ...">`, isso reaplica o default e o ESLint barra.
- **`Badge`** (`src/components/ui/badge.tsx`): variants semânticas `brand | success | warning | info | attention | highlight | danger | neutral`. Para status de domínio, prefira `StatusBadge`.

### Ícone amarrado à altura de linha (R6)

- Menu e lista com texto `text-sm` (line-height 20px): ícone **20×20**, centralizado
  verticalmente, **gap 8px** (`gap-2`) entre ícone e texto. Não ajuste ícone por ícone.
- Onde vive: itens do painel da `AppSidebar` (`renderItem` + seções do ultra admin) e
  abas do `SectionTabs`. Não há token/utilitário próprio para isso — o padrão são estes
  três valores literais (`size={20}`, `h-5 w-5`, `gap-2`) no ponto de uso.
- Fora do escopo (na época; hoje vale o ADR 0068): trilho colapsado da sidebar (ícone em pílula, rótulo 10,5px),
  `BottomNav`/`MoreSheet` (mobile, SPEC 134), itens de `DropdownMenu` (16px, padrão
  do sistema de dropdown) e ícones de meta em `text-xs` (ex.: `ObraCard`, 12/14px).

### Raio concêntrico (R11)

Para elementos aninhados parecerem certos, o raio externo é o interno mais o
padding entre eles: **externo = interno + padding**.

| Interno | Padding | Externo |
| ------- | ------- | ------- |
| 12px    | 8px     | 20px    |
| 16px    | 20px    | 36px    |
| 20px    | 24px    | 44px    |
| 24px    | 32px    | 56px    |

- Se a conta der zero ou negativa, o elemento interno é quadrado (`rounded-none`):
  ex. seção `rounded-xl` (12px) com `p-3` (12px) → linhas internas com raio 0
  (`RdoFormDialog`, seções Tarefas/Equipes/Impedimentos/Visitas).
- A regra vale só para **aninhados** — card isolado não muda.
- Modal com card interno: decidido em 10/12/2026 (§13, Q9) que os painéis
  internos vão a 0 e o modal segue `rounded-lg`. Essa é a interpretação oficial.

### Tabela

- **`DataTable`** (`src/components/data/DataTable.tsx`): tabela declarativa com `ColumnDef<T>`, sort, sticky column e os três estados (loading/erro/vazio). É a peça oficial de tabela read-only. Padrão para toda lista plana nova. Listas antigas com `<Table>` à mão estão numa lista de exceções com motivo em `src/components/navegacaoPadrao.test.ts`; arquivo novo com tabela à mão reprova.
- **Recursos de linha do `DataTable`** (SPEC 127): `rowLabel` (rótulo para leitor de tela), `rowClassName` (estado visual, ex.: convite pendente esmaecido), `renderExpanded` + `expandedIds` (linha extra com o detalhe, o pai controla quem expande). Linha com `onRowClick` é focável e abre com Enter ou Espaço. Ordenação pode ser controlada pelo pai (`sortingState`/`onSortingChange`) quando a mesma lista alimenta outra visão. `density="compact"` dá a tabela densa de edição e `extraRows` acrescenta linhas depois do corpo (ex.: "adicionar" inline). Editor na célula é um componente dentro de `cell`, controlado pela tela; total em rodapé vem de `footer` (montado por coluna). `LancamentosTable` (server-side, agrupada, virtualizada) segue com `<table>` própria, mas importa `TABLE_HEAD_CLASS` e `TABLE_CELL_DENSE_CLASS` de `ui/table.tsx`, então tem o mesmo cabeçalho do `DataTable`; tabela nova com `<table>` própria faz o mesmo. Escala de tempo de cronograma usa `ZoomSwitcher`.
- **Peso visual da tabela**: cabeçalho de 40px, 13px, peso normal, sem caixa alta; linha com `py-2.5` e divisória `border-black/5`; número sempre alinhado (`tabular-nums` vem da tabela). O tamanho da letra do cabeçalho é do `DataTable`: `className` da coluna só muda largura e visibilidade.
- **Sem caixa alta em rótulo, título de grupo ou cabeçalho** em todo o app.
- **`KPICard`**: rótulo em caixa normal, ícone cinza sem fundo, número em tinta. Vermelho (`tone="danger"`) só para o que pede ação (vencido, atrasado) e com valor diferente de zero; despesa e valor pago não são problema.
- **Início**: um bloco verde com o resumo; indicadores sem caixa dentro de caixa; vermelho só no número que pede ação; o que espera decisão ("Esperando aprovação") vem antes dos gráficos.
- **`DataTable` no celular** (SPEC 134): marque as colunas com `mobile: "title" | "subtitle" | "badge" | "trailing"` e a tabela vira lista de cards abaixo de `md` (toque abre `onRowClick`). Coluna sem papel não aparece no card; sem nenhuma coluna marcada, nada muda. `loadingLabel` é o texto lido pelo leitor de tela enquanto o esqueleto aparece ("Buscando lançamentos"). Seleção por checkbox mantém a tabela. Lista com agrupamento e ações próprias (ex.: `LancamentosListaMobile`) é componente à parte.
- **Tabela vazia: tudo centralizado** (texto, ícone e ação, na horizontal e com respiro vertical). `DataTable` já faz isso com `emptyMessage` e com o slot `emptyState` (`EmptyState`). Em tabela escrita à mão, a linha de vazio é `<TableCell colSpan={n} className="py-10 text-center text-sm text-muted-foreground">` ou um `EmptyState` dentro da célula. Um teste de varredura (`src/components/data/tabelaVazia.test.ts`) reprova linha de vazio sem `text-center` e parágrafo `Nenhum…` solto no portal Ultra.

### Pessoas

- **`AvatarStack`** (`src/components/AvatarStack.tsx`): círculo(s) de pessoa. Prop `pessoas: (string | { nome: string; avatarUrl?: string | null })[]`, `max?`, `size?: "xs" | "sm"`. Foto quando `avatarUrl` existe e carrega; iniciais coloridas como fallback (padrão Slack). Toda vez que a tela referenciar uma ou mais pessoas (responsável, assignee, membro), usa este componente, nunca monta círculo com iniciais à mão.

### Datas (digitar ou escolher no calendário)

Toda data aceita os dois caminhos: digitar (dd/mm/aaaa, com máscara) ou escolher no calendário. Calendário como único caminho é proibido. É o padrão de GOV.UK, USWDS, Polaris e Carbon. Três peças, conforme o gatilho:

- **Campo de formulário** → **`DatePicker`** (`src/components/ui/date-picker.tsx`). Fala ISO (`yyyy-MM-dd`). O campo é digitável e o clique abre o calendário sem tirar o foco. Mês e ano ficam em lista, a altura é fixa em 6 semanas e o rodapé tem o atalho "Hoje". A seta ↓ leva o foco ao calendário. Data inválida ou fora de `minDate`/`maxDate` volta ao valor anterior e mostra o motivo inline, abaixo do campo.
- **Gatilho compacto** (chip ou célula que não é campo, como o prazo na lista de tarefas) → **`DatePanel`** (`src/components/ui/date-panel.tsx`) dentro do `Popover`. Traz o campo digitável no topo, os atalhos Hoje / Amanhã / Em 1 semana e o calendário.
- **Intervalo** → `FiltroPeriodo` ("Personalizado" tem os campos De/Até digitáveis sobre o calendário).
- Máscara e leitura da data digitada vêm de `src/lib/data-digitada.ts` (`mascararData`, `parseDataDigitada`: aceita dd/mm/aaaa, dd/mm/aa e dd/mm no ano corrente). Nunca reimplementar.
- Proibido: `<Calendar>` solto numa tela, `Popover` + botão com a data montados à mão e `<Input type="date">` em tela nova.

### Filtros

- **`FiltroPeriodo`** / **`FiltroCompetencia`** (spec 024, `src/lib/periodo.ts` para presets): filtro por range de data e por mês/ano. Não reimplemente seletor de período. Montagem da barra: ver "Navegação de seção, visão e filtros".

### Formatação (sempre importar, nunca redefinir)

- `src/lib/format.ts`: `formatCurrency(value, { decimals, compact })`, `formatDate`, `formatDateShort`, `formatDateTime`. Instâncias prontas: `BRL_2`, `BRL_0`, `BRL_COMPACT`.

---

## 5. `PilarPage` e `FormDialog` (entregues, referência de props)

As duas já existem e estão em produção (`src/components/PilarPage.tsx`, `src/components/FormDialog.tsx`). Ficam aqui como referência de props; o catálogo da seção 4 é o ponto de entrada.

### `PilarPage` (envelopa PageLayout + PageHeader)

```ts
interface PilarPageProps {
  title: string;
  breadcrumbs?: Array<{ label: string; to?: string; onClick?: () => void }>;
  search?: { value: string; onChange: (v: string) => void; placeholder?: string };
  primaryAction?: { label: string; onClick: () => void; icon?: LucideIcon; feature?: Feature };
  actions?: React.ReactNode; // ações secundárias (children do PageHeader)
  sidebar?: React.ReactNode;
  className?: string;
  containerClassName?: string;
  children: React.ReactNode;
}
```

Migração típica (elimina 2 imports e o slot manual):

```tsx
// antes
<PageLayout header={<PageHeader title="Clientes" search={...} primaryAction={...} />}>
  <ClientesTable />
</PageLayout>

// depois
<PilarPage title="Clientes" search={...} primaryAction={...}>
  <ClientesTable />
</PilarPage>
```

### `FormDialog` (modal de formulário padrão)

```ts
interface FormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  size?: "sm" | "md" | "lg"; // ver escala na seção 6
  onSubmit: () => void;
  submitLabel?: string; // default "Salvar"
  cancelLabel?: string; // default "Cancelar"
  submitVariant?: "brand" | "destructive"; // default "brand"
  isPending?: boolean; // trava botões + spinner
  children: React.ReactNode; // corpo do formulário
}
```

Padroniza numa peça só: largura, footer Cancelar/Salvar, `max-h-[90vh] overflow-y-auto` e o estado de envio. Em uso em ~17 modais hoje; o resto migra por impacto ao tocar na tela (seção 10), não numa varredura só.

---

## 6. Escala de largura de modal (decisão congelada)

Pare de escolher `max-w-*` caso a caso. Hoje há 9 larguras diferentes no código. A escala oficial é:

| `size` | Largura              | Usar para                                       |
| ------ | -------------------- | ----------------------------------------------- |
| `sm`   | `max-w-sm` (~384px)  | confirmação, 1 a 2 campos                       |
| `md`   | `max-w-lg` (~512px)  | formulário padrão (a maioria)                   |
| `lg`   | `max-w-3xl` (~768px) | formulário denso, com colunas ou tabela interna |

Precisa de mais que `lg`? Não é modal, é página. Larguras fora dessa escala (`4xl`, `6xl`, `none`) não entram sem justificativa no PR.

---

### Criar dentro de um bloco: só o "+" (regra do dono, 12/2026)

Bloco com lista dentro de uma página (Propostas, Financeiro, Contatos na página do
cliente) cria item com um botão só de ícone no canto do título: `Button variant="ghost"
size="icon"` redondo com `Plus` e `aria-label` ("Nova proposta"). Nada de botão com texto
"Nova ...". Botão com texto fica para a ação principal da página (`PilarPage`) e para o
estado vazio.

## 7. Receitas (o caminho único para tarefas comuns)

**Criar uma página de lista** → `PilarPage` com `title`, `search`, `primaryAction` (com `feature`). Conteúdo em `DataTable`. Vazio com `EmptyState`. Loading com `TableSkeleton`.

**Criar um modal de formulário** → `FormDialog size="md"`. Campos de dinheiro com `MoneyInput`. Validação com Zod (`src/schemas`) e erro inline via `FormField`/`FormMessage`, não `toast.error`.

**Mostrar um status** → `<StatusBadge domain="..." status="..." />`. Se o status não existe no registry, adicione em `src/lib/status.ts`, não crie um mapa local.

**Mostrar dinheiro** → `formatCurrency` de `@/lib/format`. Decida `decimals: 0` ou `2` no ponto de uso. Nunca redefina um `formatBRL` local.

**Mostrar data** → `formatDate` de `@/lib/format`. Não escreva `new Date(d + "T00:00:00").toLocaleDateString(...)` à mão (a âncora de fuso já está na primitiva).

**Confirmar exclusão** → `ConfirmDialog variant="destructive"`, nunca `AlertDialogContent` cru.

**Colorir qualquer coisa** → token semântico (seção 3). Se falta um token, abra o gap no `tokens.css`, não use cor crua.

---

## 8. Enforcement (o que o CI barra)

O `eslint.config.js` já tem regras `no-restricted-syntax` que barram a deriva em `src/pages/**` e `src/components/**` (exceto `ui/` e `landing/`):

1. `bg-brand` + `hover:bg-brand/N` na mesma classe → use `<Button variant="brand">`.
2. `variant="orange"` → renomeada para `variant="brand"`.
3. Cor primitiva Tailwind (`bg/text/border-{emerald|red|amber|blue|slate|gray|...}-NNN`) → use token semântico.
4. `new Intl.NumberFormat` direto → importe de `@/lib/format`.

**Estado atual: severidade `warn`.** Meta (ADR 0008 D5): subir para `error` (bloqueia merge) e adicionar a regra "proibido `import { supabase }` em `src/pages/**`" (o acesso a dados vive em hooks/queries, não na página). Enquanto for `warn`, a deriva ainda entra.

---

## 9. Quando promover uma primitiva

Regra dos 3 usos. Ao ver o mesmo padrão pela terceira vez:

1. Verifique se é genérico (não regra de domínio).
2. Extraia a **melhor implementação existente**, não uma nova.
3. Documente aqui (seção 4) e no `/dev/ui` quando existir.
4. Só então adote nas features.

---

## 10. Guia para agentes de IA

Ao pedir uma tela ao Claude/Codex, use este vocabulário em vez de "faça uma tela bonita":

> Use `PilarPage`. Ação primária é a `primaryAction` (variant brand, gateada por `feature`). Lista em `DataTable`. Vazio em `EmptyState`. Formulário em `FormDialog size="md"`, dinheiro em `MoneyInput`, validação Zod com erro inline. Status via `StatusBadge` do registry. Dinheiro/data via `@/lib/format`. Exclusão via `ConfirmDialog`. Zero cor crua: só token de `tokens.css`.

Regra para o agente ao mexer em tela legada: **tocou de forma significativa, migra para o padrão.** Não faça refatoração de 50 telas de uma vez; migre por impacto ao passar por elas.

---

## 11. Fora de escopo (não padronizar agora)

O ADR 0008 fecha o escopo. Ficam de fora: DataTable genérico além do que existe, form engine próprio, telas dormentes (Projeção de caixa, Aging, DRE, WIP, Timesheet, Capacidade), a landing (marketing), e os cards do chat. Não invista esforço de padronização nesses até haver demanda.

---

## 12. Backlog de padronização (por impacto)

| #   | Ação                                                                                                                                                                               | Estado   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| 1   | Subir ESLint de `warn` para `error` + regra `supabase` em `pages/`                                                                                                                 | pendente |
| 2   | Criar `FormDialog` e `PilarPage`                                                                                                                                                   | entregue |
| 3   | Espalhar `MoneyInput`/`NumberInput`/`PercentInput` (10 telas hoje)                                                                                                                 | em curso |
| 4   | Migrar mapas de status locais (~27 arquivos) para o registry                                                                                                                       | em curso |
| 5   | Matar defs locais de moeda (~25) e datas à mão (~38 arquivos)                                                                                                                      | em curso |
| 6   | Adotar `DataTable` nas listas grandes (Receitas, Despesas, Pessoas)                                                                                                                | pendente |
| 7   | Migrar `useFinanceItems` (teto de 2000) para `useLancamentosPaginados`                                                                                                             | pendente |
| 8   | Extrair `useTimelineDrag` (dedup do motor de Gantt)                                                                                                                                | pendente |
| 9   | Criar `/dev/ui` + visual regression no Playwright existente                                                                                                                        | pendente |
| 10  | Decidir o raio do modal vs. card interno (R11, Q9): `DialogContent` 12px + padding 24px não fecha com card interno de 12px — ou o modal vai a 36px, ou os painéis internos vão a 0 | pendente |
| 11  | Varredura dos pares de ação lado a lado no mobile (R17, Q7): confirmar que todo par empilha em vez de encolher; footers de `FormDialog`/`DialogFooter` já empilham                 | pendente |

Manter esta tabela viva conforme os itens fecham.

**Lote estrutural dez/2026 (S1–S10, regras Memorisely R1–R30):** recontagem
em `staging` (77d357b7, busca por código): `toLocaleDateString` em 20 arquivos
de `src/pages/` (o §12 citava ~38 — número antigo, não recontado); `STATUS_CONFIG`
citado em 25 arquivos (inclui o registry e mapas que já derivam dele); o lote
migra por tipo (datas → moeda → status → `DataTable`), um PR por lote, e
atualiza esta tabela a cada lote fechado. Ver `SKILL.md` (raiz) e §13.

---

## 13. Decisões estruturais — lote Memorisely (dez/2026)

Registro das decisões do lote S1–S10 (plano
`~/workspace/instagram/memorisely/plano-melhorias-pilar-ui.md`). Cada item
diz onde foi implementado; o PR é o registro de revisão.

### S1 + S2 — SKILL.md e tokens por intenção

- `SKILL.md` na raiz do repo (escolha registrada: SKILL.md, não seção no
  `CLAUDE.md` — arquivo próprio, lido antes de gerar qualquer tela).
- Tokens por intenção em `src/styles/tokens.css` (§ "Intenção"):
  `--color-brand-primary`, `--color-bg-surface`, `--color-text-muted` etc.
  O Tailwind já expunha os mesmos usos com nomes curtos (`bg-brand`,
  `bg-surface-card`); não foram criados utilitários novos para não gerar
  código morto — a tabela canônica intenção → variável → utilitário está no
  `SKILL.md` §2. Estrutura Figma (Primitives + semânticos) documentada no
  `SKILL.md` §2 — o Figma não é editável por código.
- Componentes nomeados Base → Propósito → Tamanho → Estado (R27).

### S7 — Dashboard, 5 mudanças (R2)

Revisão por componente de `src/pages/inicio/index.tsx`, `KPICard.tsx` e
`src/pages/financeiro/tabs/VisaoGeral.tsx`:

1. **Lucro líquido como primário, maior** (`VisaoGeral.tsx`): o `KPICard`
   ganhou `emphasis="primary"` (número um degrau maior) e só o Lucro líquido
   usa — é a margem do mês como número grande. Porquê (R1): um só número
   domina a leitura; os demais KPIs ficam no tamanho padrão.
2. **Margem no subtítulo do primário, não num card próprio**: "Margem de X%"
   continua no subtítulo do Lucro líquido. Porquê: a margem é a leitura do
   número primário, não um segundo primário competindo com ele.
3. **Linha secundária escaneável**: receitas / despesas / a receber / a pagar
   numa só faixa (`CollapsibleKpiSection` + resumo recolhível). Porquê (R1):
   apoio comprimido numa linha, sem roubar o primário.
4. **Fluxo e pendências logo abaixo dos KPIs** (`FluxoFinanceiroCard` com as
   abas No período, Previsão e Margem, ao lado de `PedeAcaoCard`). Porquê
   (R1): contexto visual depois dos números, não antes.
5. **Detalhe como terciário tardio** (SPEC 224): categorias em rosca com a
   lista ao lado (`CategoriaRoscaCard`: nome, porcentagem e valor sempre à
   vista, sem depender do hover), vencimentos, projetos, contas e clientes
   (`PaineisDaVisao`). Porquê (R2): informação-chave na superfície, detalhe
   depois, e o gráfico nunca é a única fonte do número. O top 5 saiu.

- A barra "Pergunte aos agentes" segue em 2º lugar no Início — ver S8.

### S8 — Decidido: manter a IA como recurso central (10/12/2026)

Decisão do Matheus: **manter** o item fixo "Agentes" na navegação desktop
(`src/lib/modules.ts`, `/agentes`, ícone `Sparkles`) e a barra "Pergunte aos
agentes" em 2º lugar no Início, assumindo a IA como recurso central. Não
remover nenhum dos dois. O slogan novo ("Gestão para quem entrega projetos
e obras.") continua valendo — a decisão foi só sobre a navegação, não sobre
voltar o headline de IA. Nenhuma mudança de código neste item.

### S9 — Hero com tokens fluidos

Títulos do hero usam `text-display`/`text-h1` (tokens com `clamp()`), nunca
`text-[62px]` arbitrário; o teto de `display` foi alinhado ao maior título
real (64px). Valores de hero de site — não transplantar para telas densas.

### S10 — Mobile: coluna única e fluxo rolável

Regra de desenho (não código em massa): todo menu mobile novo em coluna
única com grupos e títulos de seção (R12); toda tela mobile do portal como
fluxo rolável completo, não pôster (R22). Revisão em dez/2026:
**nenhum menu em 2 colunas encontrado** (`MoreSheet.tsx`, `BottomNav.tsx`
— linhas de 52px, texto 17px, coluna única). As duas regras estão no
`SKILL.md` §7.

### Q9 — Raio concêntrico: painéis internos a 0 (decisão 10/12/2026)

Modal a 36px seria global (todo `DialogContent`); painéis internos a 0 é
localizado (só as linhas internas aninhadas). Escolha: **painéis internos
a 0** (`rounded-none` nas linhas internas do `RdoFormDialog.tsx`, mesmo
padrão já aplicado no lote de quick wins). O modal segue `rounded-lg`.
Fórmula R11 registrada na seção 4 do DS pelo lote de quick wins.

### Q10 — BentoSection mantida (decisão 10/12/2026)

A grade de funcionalidades do marketing é orientada a conteúdo: cada cartão
desenha o que o recurso faz e só entra o que está no ar. Um sinal isolado
de "cara de IA" não condena; converter para grade simples perderia os
desenhos por recurso. Mantida como está. Sombra colorida `shadow-brand/20`
trocada por `shadow-elegant`/`shadow-popover` nas telas de auth (padrão do
Login do lote de quick wins).

### S6 — Deriva: recontagem em staging (10/12/2026)

Números do §12 (~27 status / ~25 moedas / ~38 datas) eram do próprio DS e
não tinham sido recontados. Recontagem por busca no `staging` (77d357b7):
`toLocaleDateString` em **20 arquivos** de `src/pages/`; `STATUS_CONFIG`
citado em **25 arquivos** (inclui `src/lib/status.ts` e mapas que já
derivam do registry, ex.: `usePropostas.ts`); moeda local medida por
`style: "currency"`/`NumberFormat` fora de `@/lib/format` no lote de
migração. Migração em lotes por tipo, um PR por lote, com revisão — nunca
tudo de uma vez.

### Fechamento dos parciais (11/12/2026)

- **R2:** as 5 mudanças do Dashboard (S7) estão em código (`VisaoGeral.tsx`:
  `emphasis="primary"`, margem no subtítulo, `CollapsibleKpiSection`,
  `FluxoFinanceiroCard`; o top 5 saiu na SPEC 224). Item fechado.
- **R3:** checklist em `docs/design/checklist-revisao-tela.md`.
- **R5:** método documentado, sem aplicação prevista. A fonte do produto está
  decidida e não há proposta de fonte display no repo.
- **R11:** vale a decisão Q9 (painéis internos a 0).
- **R15:** blocos de decisão também em cartão e transferência. Os outros
  formulários seguem sem blocos até serem revistos um a um.
- **R18:** teste feito na grade "Para quem" do site: sem fundo nem borda, fundo
  no hover. A BentoSection não mudou.
- **R20:** `EmptyStateIllustration` (relevo em CSS, flutuação de 4px, parada
  com `prefers-reduced-motion`).
- **R27:** nenhum nome de componente abreviado ou genérico encontrado; nada
  renomeado.
- **R30:** curvas em um só lugar (`--ease-out-expo`, `--ease-out-quint`,
  `--ease-spring`). Ficam de fora a respiração da marca (`pm-breathe`) e a
  entrada de rota, que usa a Web Animations API e não lê variável CSS.
- **Q10:** `animate-pulse-slow` das telas de entrada era uma classe sem
  animação definida; removida. Nenhum gradiente "aurora" restante no app.

### R31–R38 — Lote Memorisely (10/12/2026)

Fonte: `~/workspace/instagram/memorisely/cobertura-regras.md` (Frente B).
Regras no `SKILL.md` §12. Cada item diz onde foi implementado.

### R31 — Card de conteúdo vende confiança

- Preço visível + dado de confiança à direita (leitura em F). Aplicado:
  `ObraCard.tsx` mostra o orçado (previsto) compacto no rodapé, com o
  exato (previsto/realizado) no tooltip; `ProjectCard.tsx` mostra o prazo
  à direita (dias, ou "Pausado", "No prazo" e "Com atraso"); a margem saiu do
  card a pedido do dono (29/12/2026) e fica na lista e no detalhe. O resto do card
  já cumpria a regra (`KanbanCard`: título em até 2 linhas, subtítulo em 1,
  `rounded-lg`, `shadow-sm`/`hover:shadow-md`, sem botões desnecessários).

### R32 — Sidebar sem painel cinza

> Superado em 2026-12-21 pelo ADR 0068: trilho e painel usam `surface-rail` e `surface-sidebar`.

- Trilho sem `bg-muted/50`: mesmo branco do painel, só a borda separa
  (`AppSidebar.tsx`). Texto à esquerda, ícones 18–20px, avatar pequeno,
  itens menos importantes no menu do avatar e tooltips no trilho e no
  painel (expandido e recolhido). Selos com contraste AA: Ink sobre brand
  12,4:1; `ContadorPendencias` usa `danger-strong` sobre `danger-soft`.
- **Pendente (decisão):** o selo "Em breve" em item de módulo
  (`renderItem`, `item.badge === "em breve"`) foi mantido. Tirar o selo
  faria o módulo parecer disponível; é decisão de produto do Matheus,
  não correção de código.

### R33 — Tab bar funcional

- Verificado já aplicado: rótulos em title case (`BottomNav.tsx`,
  "Início", "Gestão", "Projetos", "Obra", "Menu"), grade uniforme
  (`flex-1` por item), blur de fundo (`vidro-liquido`, `backdrop-filter:
blur(16px) saturate(180%)`), estado ativo claro (lente verde). Aplicado
  neste lote: bolinha de novidades no avatar do `MoreSheet.tsx` (perfil),
  espelhando a sidebar desktop.
- **Pendentes (decisões):** FAB como aba central com rótulo (conflita com
  SPEC 134 / decisão R13 de manter o `MobileFab` — ver item 24 do backlog);
  aba de perfil dedicada (conflita com a ordem de 5 itens decidida pelo
  dono em 12/11 e com o ADR 0040 — o perfil vive no Menu, com avatar).

### R34 — Formulário de senha

- Cadastro e reset já tinham mostrar/ocultar + requisitos em tempo real +
  medidor (cadastro). Lacunas fechadas neste lote: `TrocarSenhaForm.tsx`
  (portal) ganhou medidor + checklist ao vivo no lugar da dica estática e
  mostrar/ocultar na confirmação; `PasswordReset.tsx` ganhou o medidor;
  `Signup.tsx` ganhou o link "Esqueci a senha" no rodapé. Rótulo visível
  sempre — nunca o placeholder como único rótulo (ressalva da fonte).
- **Pendente (decisão de desenho):** título menor e alinhado ao formulário
  — as telas de auth usam composição centralizada (logo + título + form
  centralizados); alinhar o título à esquerda seria redesenhar a página,
  não aplicar a regra. Não feito neste lote.

### R35 — Menor tela primeiro

- Regra de desenho, sem código em massa: começar pelo menor viewport (ex.:
  iPhone SE) e escalar para cima. Referência aplicada: o portal do cliente
  (`ClienteShell.tsx` — subtítulo some no mobile, nomes truncados, botões
  que viram ícone). Vale para toda tela nova do portal e do app mobile.

### R36 — Lista com marcadores

- Ícone por item, resumo de 3–4 palavras destacado com cor, máx. 3 linhas.
  Referência aplicada: `PasswordRequirements` (ícone por requisito, cor
  quando atendido) e `TrocarSenhaForm` (a checklist ao vivo substitui a
  dica estática). Listas do site (`PlanCards`, `IncluidoEmTodos`) já têm
  ícone por item e 1 linha cada.
- **Pendente (copy):** o resumo colorido nas listas de planos do site —
  as strings (`"Até 10 projetos ativos"`, `"Suporte por e-mail e
WhatsApp"`) não se dividem em resumo + resto sem reescrever a copy.
  Não inventado neste lote.

### R37 — 5 estados do botão

- Tokens `--shadow-btn` / `--shadow-btn-hover` / `--shadow-btn-pressed`
  (`tokens.css`, expostos em `tailwind.config.ts` como `shadow-btn` etc.)
  e aplicação em `button.tsx` nas variantes com elevação (primário,
  secundário, destrutivo): sombra no enabled, maior no hover, interna no
  pressed, nenhuma no disabled; Focused mantém o anel `ring-2`
  (obrigatório p/ teclado, ver R38). Outline/ghost/link não levam sombra:
  o sinal deles é borda/fundo.

### R38 — Acessibilidade prática

- Procedimento em `docs/design/checklist-acessibilidade.md`: simular os 8
  tipos de deficiência de visão de cores nas cores de status (verde/
  vermelho de margem e prazos, semáforo de custo) e anotar a ordem de
  foco/tabulação dos formulários antes de publicar uma tela. Aplicado
  neste lote: botões mostrar/ocultar de `PasswordReset.tsx` entraram na
  ordem de tabulação (antes `tabIndex={-1}`) e ganharam `aria-label` +
  `aria-pressed`, como no cadastro.

### nº 95–96 — Base Programming (10/12/2026)

- **nº 95 — Um só botão primário por tela + progressive disclosure
  ("Mais"):** entra no checklist do `SKILL.md` §10, item 9, com a fonte
  (post https://www.instagram.com/p/DgsJW_qti_g/). Auditoria das telas
  com muitos botões (obra, financeiro) ainda por fazer — a regra é
  diretriz, não migração em massa neste lote.
- **nº 96 — Checklist da sidebar:** parcial. Trilho colapsado só com
  ícones: sim. Busca com atalho `/`: sim, mas no `PageHeader`, não no
  topo da sidebar. ≤5 primários e secundários no rodapé: não verificados
  — o painel tem muitos itens por módulo. Não inventado.

### Decisões pendentes do PR #1208

Registradas para o Matheus decidir. Até lá vale o comportamento atual.

| #   | Decisão                                            | Hoje                          | O que trava                                      |
| --- | -------------------------------------------------- | ----------------------------- | ------------------------------------------------ |
| 1   | Selo "Em breve" em item de módulo (R32)            | Mantido                       | Tirar faria o módulo parecer disponível          |
| 2   | FAB como aba central com rótulo (R13/R33)          | `MobileFab` flutuante         | Conflita com a SPEC 134 e com a decisão de R13   |
| 3   | Aba de perfil dedicada (R33)                       | Perfil no Menu, com avatar    | Conflita com a ordem de 5 itens e com o ADR 0040 |
| 4   | Título menor e alinhado nas telas de auth (R34)    | Composição centralizada       | Exige redesenhar a página; não foi feito         |
| 5   | Resumo colorido nas listas de planos do site (R36) | Um ícone e uma linha por item | As frases não se dividem sem reescrever a copy   |

### Onde vive o detalhe das regras

- [`regras-design.md`](regras-design.md): R1–R38, com porquê, fonte e status.
- [`base-conhecimento-programming.md`](base-conhecimento-programming.md):
  regras de produto, segurança e arquitetura, e nº 95–96.
