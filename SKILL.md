# SKILL.md — Pilar

Regras de design e marca da Pilar para quem gera telas — humano ou IA.
Este arquivo é a entrada obrigatória de toda geração de tela: leia antes de
gerar, não depois. O contrato completo vive em
`docs/design/PILAR_DESIGN_SYSTEM.md` (o DS); a marca, em `brand/`.
Em caso de conflito, vale o DS; em caso de conflito com este arquivo, vale
a decisão mais recente registrada no DS §13.

## 0. Posicionamento (não reabrir)

- **Slogan:** "Gestão para quem entrega projetos e obras." Pilar é para o
  Brasil inteiro — nunca cite Marília ou qualquer cidade.
- **IA como recurso central (S8, decidido 10/12/2026 pelo Matheus):** o item
  fixo "Agentes" fica na navegação desktop (`src/lib/modules.ts`) e a barra
  "Pergunte aos agentes" fica em 2º lugar no Início. **Não remover nenhum
  dos dois.** O slogan novo continua valendo — a decisão foi só sobre manter
  a IA na navegação, não sobre voltar o headline de IA. Metas sociais
  (title/description/OG/Twitter/JSON-LD) já usam o slogan novo (Q1).
- **Nunca dizer "Em breve"** sobre funcionalidade. Se não está confirmado
  no ar, não diga nada sobre disponibilidade. "Já disponível" só com
  confirmação explícita do Matheus.
- **Não inventar prova:** sem depoimento de cliente, sem número de cliente,
  sem "case" — a Pilar está em prospecção. Dor de reunião só em agregado
  e anonimizado, nunca um post sobre uma reunião nem nomeando lead.

## 1. Marca

- **Paper `#FCFCFC` + Ink `#1A1A1A`.** Verde `#A4EC86` só como tempero
  (fundo de botão primário com texto Ink, selo, detalhe). **Nunca `#A4EC86`
  como texto.** Verde forte `#366B1F` para texto/traço/ação verde sobre
  claro (passa AA). **Nunca `#15562D` como fundo** (0 ocorrências — manter).
- **Um só elemento verde por tela/seção** (o número, o selo ou o botão —
  nunca os três juntos). Verde nunca é cor de texto sobre claro.
- **Títulos: Geist Medium 500, sentence case, alinhados à esquerda,**
  tracking `-0,035em`. **Inter só na UI de produto**, nunca em título de
  marca. Nada de terceira família de fonte.
- **Logo real, nunca redesenhado nem gerado por IA.**
  `brand/` é a fonte: `color.md`, `typography.md`, `design-language.md`,
  `imagery.md`, `social-instagram.md`.
- **Imagens:** gente/obra reais ou banco verificado (Pexels etc.). Nunca
  apresentar imagem gerada como foto real. Ícone 3D de ilustração de UI
  (ex.: empty state) pode ser gerado — ilustração não é foto.

## 2. Tokens por intenção (S2, R24/R27/R28)

- Nome de token por **intenção**, nunca por aparência: `color.brand.primary`,
  `color.bg.surface`, `color.text.muted` — nunca `green-500`, `gray-200`
  nem Tailwind cru. Em `src/styles/tokens.css` há duas camadas:
  **Primitives** (`--c-*`, paleta bruta, proibido usar direto) e
  **Semantic** (a intenção, o que o código consome), mais os aliases
  `--color-*` (§ "Intenção") para uso fora do Tailwind.
- Mapeamento canônico (intenção → variável → utilitário Tailwind):

  | Intenção                          | Variável                 | Tailwind                |
  | --------------------------------- | ------------------------ | ----------------------- |
  | marca primária                    | `--color-brand-primary`  | `bg-brand`              |
  | marca suave (grandes superfícies) | `--color-brand-soft`     | `bg-brand-soft`         |
  | superfície de card/modal          | `--color-bg-surface`     | `bg-surface-card`       |
  | fundo do app                      | `--color-bg-app`         | `bg-surface-app`        |
  | texto primário                    | `--color-text-primary`   | `text-ink`              |
  | texto secundário                  | `--color-text-muted`     | `text-muted-foreground` |
  | borda padrão                      | `--color-border-default` | `border-border`         |
  | verde forte p/ texto/ação         | `--color-action-strong`  | `text-positive-strong`  |

- **Componentes: Base → Propósito → Tamanho → Estado** (R27):
  `button-primary-large-hover`, `card-obra-compact`, `input-text-error`.
  Nome descritivo primeiro ("button", não "BTN"), depois propósito
  (`primary`, `secondary`, `destructive`), tamanho e estado
  (`hover`, `active`, `disabled`).
- **Figma (não editável por código — estrutura a seguir no arquivo):**
  coleção "Primitives" (neutros) + coleção semântica por uso
  (`Color/Bg`, `Bg Surface`, `Hover`, `Active`, com modos Light/Dark
  ligados aos primitivos). É a mesma estrutura das duas camadas do
  `tokens.css`; quando houver modo escuro, ele nasce aqui (R8: fundo é o
  tom mais escuro, elevação clareia a superfície — **nunca inverter as
  cores do modo claro às pressas**; modo escuro é projeto próprio).
- **Ícones:** uma só biblioteca, `lucide-react` (0 ocorrências de
  `react-icons`). Não desenhar ícone próprio (R29). Ícone do tamanho da
  altura de linha do texto: **20×20 com texto de line-height 20px,
  gap 8px** (R6). Traço do ícone = peso da fonte.

## 3. Tipografia e grade

- **Piso de 12px.** Nada de 8, 9, 10 ou 11px, em lugar nenhum
  (`typography.md` §4). Exceção única: 11px só para rótulo em caixa-alta
  ≥500 com tracking ≥+0,04em, documentado em
  `docs/design/exceptions-11px.md`. Não usar `text-2xs`/`text-3xs`/
  `text-[10px]`/`text-[11px]` (o lint reprova).
- **Escala de título do hero (site, R4):** título 64/72, 72/80, 80/96;
  corpo 16/24, 20/28, 24/32; botão 14/20, 16/24, 18/28; label 10/16,
  12/16, 14/16; espaço entre textos 24/32/40px. Usar os tokens fluidos
  `display`/`h1–h4`/`lead` com `clamp()` — nunca `text-[62px]` arbitrário.
  Valores de hero de site: **não transplantar para as telas densas do app**.
- **Grade de 4px** (R10): todos os espaçamentos múltiplos de 4
  (4/8/12/16/24/32). Um único valor repetido vale mais que vários próximos.
- **Raio concêntrico** (R11): raio externo = raio interno + padding
  (12+8=20, 16+20=36, 20+24=44, 24+32=56). Só em elementos aninhados;
  não mexer em card isolado. Decisão Q9 (10/12/2026): **painéis internos
  a 0** (`rounded-none` nas linhas internas) em vez de mudar o modal
  global para 36px — a correção é localizada; o modal segue `rounded-lg`.
- **Botão primário: largura mínima 120px** (token
  `--button-primary-min-width`, R17). Par de ações lado a lado nunca
  desalinhado; no mobile apertado o par empilha, não encolhe o botão.

## 4. Hierarquia (R1/R2/R3)

- **1 dado principal, 1 linha secundária, 1 contexto terciário** (R1).
  Dashboard: margem do mês como número grande (primário); obras em
  andamento / prazo / custo como linha secundária escaneável; gráfico
  orçado × realizado como terciário. `KPICard` já aplica: número primeiro,
  grande, `tabular-nums`; cor só por `TONE_VALUE` (só dinheiro colore).
- **Redesign se prova em 5 mudanças pequenas, cada uma com um porquê**
  (R2). Revisar por componente, antes/depois — nunca redesenhar no escuro.
  Ver as 5 mudanças do dashboard em DS §13.
- **Toda decisão de UI tem um motivo legível** (R3): não sobrecarregar a
  cor da marca; ícones em bloco para escanear; superfícies sutis em vez
  de borda gritando; raio fechado para unir inputs num container.

Antes de mostrar uma tela, passe pelo checklist em
`docs/design/checklist-revisao-tela.md` (R3).

## 5. Formulários (R14/R15/R16)

- **Dropdown é a assinatura da IA** (R14): poucas opções viram **rádio
  visível com pergunta clara** (`EscolhaChips` ou `RadioGroup`); multi-select
  vira **chips selecionáveis** (`EscolhaChips multiplo`); dropdown só para
  listas longas (ex.: lista de clientes, responsáveis). Inventário dos
  `Select` existentes em `docs/design/inventario-selects.md`.
- **Agrupar por decisões, não por campos** (R15): cadastro de obra e
  lançamento de medição em blocos com títulos (obra → etapa → valores →
  anexos; dia → condições → tarefas → valores).
- **Cadastro/login:** login social (Google, via Supabase, `redirectTo` no
  próprio domínio) em destaque, cadastro e login na mesma tela, sem pedir
  dado desnecessário no primeiro acesso (R16).
- **Senha (R34):** mostrar/ocultar senha em todos os campos de senha
  (cadastro, reset e troca no portal), rótulo visível sempre — nunca o
  placeholder como único rótulo — requisitos com feedback em tempo real +
  medidor de força (Fraca → Excelente), botão em title case e link
  "Esqueci a senha" no rodapé do cadastro. `PasswordStrengthIndicator` +
  `PasswordRequirements` (`@/lib/passwordPolicy`) nos três formulários.
- Regras de produto, segurança e arquitetura que não são de UI (onboarding,
  login, checklist de segurança, dicionário de negócio):
  [`docs/design/base-conhecimento-programming.md`](docs/design/base-conhecimento-programming.md).

## 6. Modais, vazios, erro, carregamento (R19/R20/R21)

- **Modal de confirmação: verbo + substantivo, nunca "Are you sure?"**
  (R19). Título "Excluir obra?", frase dizendo o que será apagado
  ("vai apagar permanentemente 'Obra X'"), botões "Cancelar" /
  "Excluir obra" (ação escrita, não "Sim"), destrutiva como primário.
  **Toda exclusão passa por `ConfirmDialog`** — nunca montar
  `AlertDialogContent` cru. `ConfirmDialog` aceita `children` (campo
  dentro do diálogo, ex.: data de conclusão, justificativa) e
  `confirmDisabled` (trava o confirmar até o campo estar válido — sem
  fechar o diálogo sem executar a ação).
- **Empty state com personalidade, não tela vazia** (R20): usar o
  `EmptyState` oficial (ação primária, copy que ensina a primeira ação).
  Nunca parágrafo "Nenhum…" solto nem vazio montado à mão com `Card`.
- **Carregamento: feedback imediato, nunca tela parada** (R21): `Skeleton`
  onde o formato é conhecido, `PageLoader` onde não é; **erro de carga
  sempre com "Tentar de novo"** (padrão de Início/Obras/Projetos). Nunca
  tela branca parada, nunca véu + esqueleto em sequência para o mesmo dado.
- **Transições** (R30): Contexto (trocar de aba/filtrar), Drill (entrar
  no detalhe) e Continuidade (card que expande). Um só easing/timing.

## 7. Navegação e mobile (R12/R13/R22)

- **Menu mobile: uma coluna só, com grupos e títulos de seção** (R12)
  (Obras, Financeiro, Documentos). Nada de grade de 2 colunas.
- **Tab bar só navega** (R13): nada de botão de ação nela. Ação no centro
  só se for 1 ação, com rótulo único e inequívoco; se houver ambiguidade
  ("adicionar o quê?"), vira aba normal ou sai da tab bar. O FAB mobile
  atual (44px, verde) é desvio documentado (SPEC 134), baixa gravidade —
  não trocar por aba central sem teste.
- **Não desenhar no frame fixo do iPhone** (R22): estender a altura e
  desenhar o **fluxo rolável completo**. Portal do cliente no celular é a
  tela mais usada fora do escritório — desenhar o fluxo, não um pôster.
- **Desktop:** trilho de módulos sempre visível; ações diárias visíveis,
  sem hambúrguer escondendo o dia a dia. Máx. 5 abas no mobile, Home à
  esquerda. "Agentes" fica fixo no desktop e no Menu do mobile (S8).
- **Sidebar (R32):** sem painel cinza (trilho e painel no mesmo branco, só
  a borda separa); texto à esquerda; recolhível (⌘B) com tooltips nos dois
  estados; itens menos importantes junto ao avatar (Configurações, Ajuda,
  Feedback, Sair no menu do avatar); selos de notificação com contraste AA
  (Ink sobre brand 12,4:1; `ContadorPendencias` usa `danger-strong` sobre
  `danger-soft`); estados hover/active com peso da fonte.
- **Tab bar (R33):** rótulos em title case, nunca CAIXA ALTA; grade com
  espaçamento uniforme (`flex-1` por item, alvo de toque); estados ativos
  claros; aba de perfil com avatar + bolinha de notificação; blur de fundo
  - mudança sutil de opacidade. O FAB mobile segue como desvio documentado
    (SPEC 134, R13) — virar aba central é decisão, não correção.
- **Desenhar primeiro para a menor tela (R35):** começar pelo menor viewport
  (ex.: iPhone SE) e escalar para cima — nunca desenhar na maior tela e
  consertar depois. O portal do cliente é a referência: header enxuto,
  nomes truncados, subtítulos que somem no mobile.

## 8. Tabelas, dados e formatação

- **Um só lugar define o formato** (`src/lib/format.ts`): `formatCurrency`,
  `formatDate`, `formatDateShort`, `formatPercent`. Nunca `Intl.NumberFormat`
  em página, nunca `formatDate` local, nunca moeda/data à mão.
- **Status:** registry único em `src/lib/status.ts` + `StatusBadge`.
  Nunca mapa local de status; se falta um status, adicione ao registry.
- **Listas grandes:** `DataTable` (sort, sticky column, três estados,
  mobile vira cards). Não montar `<Table>` à mão em lista nova.
- **Dinheiro:** `MoneyInput`/`NumberInput`/`PercentInput` em vez de
  `<Input>` cru com parse à mão.
- **KPIs:** número primeiro, grande, `tabular-nums`; rótulo 12px caixa-alta;
  delta com seta + "novo neste período".

## 9. Site (marketing)

- Heróis com tokens fluidos (`text-display`/`text-h1`, R4/S9); teto de
  `display` alinhado ao maior título real (64px). Títulos Geist Medium 500,
  tracking `-0,035em`, sentence case.
- **BentoSection mantida (decisão 10/12/2026):** a grade de funcionalidades
  é orientada a conteúdo — cada cartão desenha o que o recurso faz e só
  entra o que está no ar. Um sinal isolado de "cara de IA" não condena;
  converter para grade simples perderia os desenhos por recurso.
- **R18 (cards sem fundo) vale para grade de conteúdo do site, como
  teste — nunca para painel de tela de produto**, onde a Pilar pede card
  limpo com borda.

## 10. Checklist "cara de IA" (R23)

Antes de publicar qualquer tela gerada por IA, verificar:

1. Tem dropdown onde cabia rádio/chips? → trocar (R14).
2. Tem ação na tab bar? → tirar (R13).
3. Os ícones seguem a altura de linha (20px/20px, gap 8px)? → amarrar (R6).
4. Verde como texto sobre claro? → Ink ou `#366B1F` (R7).
5. Texto abaixo de 12px? → subir (piso, §3).
6. Gradiente roxo, 3 cards de benefícios, Bento vazio, depoimento falso,
   texto genérico ("alavancar", "revolução")? → tirar.
7. "Em breve" em algum lugar? → tirar (§0).
8. "Agentes de IA" fora da navegação/conteúdo de IA? → trocar pelo slogan.
9. Mais de um botão primário na tela? → só um primário; o resto vira
   secundário/terciário ou vai para "Mais" (nº 95, §12).
10. Cores de status (verde/vermelho de margem e prazos) testadas contra
    daltonismo e ordem de tabulação anotada? → ver checklist R38 (§12 e
    `docs/design/checklist-acessibilidade.md`).

## 11. Regras R1–R30 (resumo)

Detalhe, números, fontes e status de cada regra em
[`docs/design/regras-design.md`](docs/design/regras-design.md).

- **R1** hierarquia 1+1+1 · [detalhe](docs/design/regras-design.md#r1--hierarquia-111)
- **R2** redesign em 5 mudanças, cada uma com porquê · [detalhe](docs/design/regras-design.md#r2--redesign-em-5-mudanças-com-porquê)
- **R3** toda decisão tem motivo legível · [detalhe](docs/design/regras-design.md#r3--toda-decisão-tem-motivo-legível)
- **R4** escala do hero, só no site · [detalhe](docs/design/regras-design.md#r4--escala-de-hero)
- **R5** fonte pela anatomia (método; a fonte já é Geist) · [detalhe](docs/design/regras-design.md#r5--fonte-pela-anatomia)
- **R6** ícone na altura da linha (20/20, gap 8px) · [detalhe](docs/design/regras-design.md#r6--ícone-na-altura-da-linha)
- **R7** cor da marca não é cor de UI · [detalhe](docs/design/regras-design.md#r7--cor-da-marca-não-é-cor-de-ui)
- **R8** modo escuro não é inversão · [detalhe](docs/design/regras-design.md#r8--modo-escuro-não-é-inversão)
- **R9** um só elemento verde por tela · [detalhe](docs/design/regras-design.md#r9--não-sobrecarregar-a-cor-da-marca)
- **R10** grade de 4px · [detalhe](docs/design/regras-design.md#r10--grade-de-4px)
- **R11** raio concêntrico em elementos aninhados · [detalhe](docs/design/regras-design.md#r11--raio-concêntrico)
- **R12** menu mobile em coluna única · [detalhe](docs/design/regras-design.md#r12--menu-mobile-em-coluna-única)
- **R13** tab bar só navega · [detalhe](docs/design/regras-design.md#r13--tab-bar-só-navega)
- **R14** até 5 opções viram rádio ou chips · [detalhe](docs/design/regras-design.md#r14--dropdown-é-a-assinatura-da-ia)
- **R15** formulário agrupado por decisões · [detalhe](docs/design/regras-design.md#r15--formulário-por-decisões)
- **R16** login e cadastro juntos, social primeiro · [detalhe](docs/design/regras-design.md#r16--login-e-cadastro-juntos-social-primeiro)
- **R17** botão primário com no mínimo 120px · [detalhe](docs/design/regras-design.md#r17--largura-mínima-do-botão-primário)
- **R18** cards sem fundo (só grade de conteúdo do site, teste) · [detalhe](docs/design/regras-design.md#r18--cards-sem-fundo)
- **R19** modal com verbo e substantivo · [detalhe](docs/design/regras-design.md#r19--modal-com-verbo-e-substantivo)
- **R20** empty state com personalidade · [detalhe](docs/design/regras-design.md#r20--empty-state-com-personalidade)
- **R21** feedback imediato de carregamento · [detalhe](docs/design/regras-design.md#r21--carregamento-com-feedback-imediato)
- **R22** fluxo rolável, não frame fixo · [detalhe](docs/design/regras-design.md#r22--fluxo-rolável-não-frame-fixo)
- **R23** os 3 sinais de IA · [detalhe](docs/design/regras-design.md#r23--os-3-sinais-de-ia)
- **R24** token por intenção · [detalhe](docs/design/regras-design.md#r24--token-por-intenção)
- **R25** SKILL.md antes de gerar · [detalhe](docs/design/regras-design.md#r25--skillmd-antes-de-gerar)
- **R26** design system é o brief da IA · [detalhe](docs/design/regras-design.md#r26--o-design-system-é-o-brief-da-ia)
- **R27** nome Base, Propósito, Tamanho, Estado · [detalhe](docs/design/regras-design.md#r27--nome-base-propósito-tamanho-estado)
- **R28** primitivos e semânticos no Figma · [detalhe](docs/design/regras-design.md#r28--primitivos-e-semânticos)
- **R29** uma só biblioteca de ícones · [detalhe](docs/design/regras-design.md#r29--uma-só-biblioteca-de-ícones)
- **R30** transições de contexto, drill e continuidade · [detalhe](docs/design/regras-design.md#r30--três-tipos-de-transição)

As lacunas de erros de validação e de acessibilidade foram preenchidas por R34
e R38 (§12). Para tabelas e dashboards não há regra própria: vale a base nº 92.

## 12. Regras R31–R38 (lote dez/2026) + base Programming nº 95–96

Fonte: `~/workspace/instagram/memorisely/cobertura-regras.md` (Frente B,
10/12/2026). Detalhe e decisões no DS §13.

- **R31 — Card de conteúdo vende confiança:** preço visível; dado de
  confiança (margem, prazo) à direita (leitura em F); títulos empilhados,
  texto e legenda curtos, secundário em cinza mais claro, sem botões
  desnecessários, cantos arredondados, sombra suave. Aplicado:
  `ObraCard` mostra o orçado (previsto) compacto no rodapé;
  `ProjectCard` mostra a margem bruta à direita (só com acesso a
  financeiro). Fontes: [Design better UI Cards](https://www.instagram.com/reel/C1sBIzKtPUV/)
  e [card básico → incrível](https://www.instagram.com/reel/DAaZKcFg6N5/).
- **R32 — Sidebar sem painel cinza:** ver §7. Fontes:
  [Design better sidebar navigation](https://www.instagram.com/reel/C_ke4-BgOtm/)
  e [10 updates para a sidebar](https://www.instagram.com/reel/C6dbkakA9MO/).
- **R33 — Tab bar funcional:** ver §7. Fonte:
  [Design better mobile tab bars](https://www.instagram.com/reel/C_aHJfNgxgs/).
- **R34 — Formulário de senha:** ver §5. Fonte:
  [Design better password forms](https://www.instagram.com/reel/C7zCERdtyGB/).
- **R35 — Menor tela primeiro:** ver §7. Fonte:
  [Start with the smallest size](https://www.instagram.com/reel/DCou06YgsgN/).
- **R36 — Lista com marcadores:** um ícone por item; resumo de 3–4 palavras
  destacado com cor; cada item com no máximo 3 linhas. Vale para listas do
  site (recursos/benefícios), do app (instruções e checklists, ex.:
  documentos pendentes por etapa) e do portal (próximos passos da obra).
  Referência aplicada: `PasswordRequirements` (ícone por requisito, cor
  quando atendido). Fonte:
  [Design better bullet lists](https://www.instagram.com/reel/CeRTlg8jHU9/).
- **R37 — 5 estados do botão:** Enabled (sombra, o sinal mais acessível de
  "clica"), Hover (sombra maior + fundo), Pressed (sombra externa some +
  sombra interna leve), Focused (anel, obrigatório p/ teclado), Disabled
  (sem sombra + opacidade). Tokens `--shadow-btn` / `--shadow-btn-hover` /
  `--shadow-btn-pressed` (`tokens.css` + `tailwind.config.ts`), aplicados
  às variantes com elevação em `button.tsx` (primário, secundário,
  destrutivo); outline/ghost/link usam borda/fundo como sinal, sem sombra.
  Fonte: [Button states](https://www.instagram.com/p/B_ZHN2zgPcZ/).
- **R38 — Acessibilidade prática:** antes de publicar uma tela, simular os
  8 tipos de deficiência de visão de cores (em especial verde/vermelho de
  margem e prazos) e anotar a ordem de foco/tabulação dos formulários.
  Procedimento em `docs/design/checklist-acessibilidade.md`. Recurso
  citado na fonte: accessguide.io. Fonte:
  [3 plugins de acessibilidade](https://www.instagram.com/reel/Cc8RVW7jaaK/).
- **nº 95 — Um só botão primário por tela + progressive disclosure:**
  uma tela tem UM botão primário; ações secundárias viram botão "Mais"
  (bottom sheet) ou terciário. Trocar identificadores genéricos por reais
  nas transações (ex.: logo do banco em vez de seta genérica). Auditar
  telas com muitos botões (obra, financeiro) antes de aplicar em massa —
  a regra entra no checklist §10, item 9. Fonte (post citado pelo Matheus):
  https://www.instagram.com/p/DgsJW_qti_g/ (@memorisely, 08/12/2026).
- **nº 96 — Checklist da sidebar:** ≤5 itens primários, busca no topo com
  atalho, secundários no rodapé, colapsada só com ícones. Parcialmente
  aplicado (trilho colapsado só com ícones; busca com atalho `/` no
  `PageHeader`, não no topo da sidebar; ≤5 primários e secundários no
  rodapé não verificados — o painel tem muitos itens por módulo). Ver DS §13.

**Pendências de aplicação:**

- nº 95: aplicar tela a tela, começando por obra e financeiro.
- nº 96: levar a busca com atalho para o topo da sidebar (hoje no
  `PageHeader`).

Detalhe completo de R31–R38 em
[`docs/design/regras-design.md`](docs/design/regras-design.md).

## 13. O que NÃO fazer

- Não usar `#15562D` como fundo nem `#A4EC86` como texto/fundo de botão.
- Não inverter as cores para fazer modo escuro às pressas (R8).
- Não aplicar R18 a painel de tela de produto (§9).
- Não trocar o FAB mobile por aba central sem teste (R13).
- Não apresentar imagem gerada como foto real (§1).
- Não criar outro post "Conheça a Pilar" / "Prazer, Pilar" (Instagram).
- Não publicar nada no Instagram nem mudar bio/site sem aprovação do Matheus.
- Não inventar comportamento nem quebrar o build para fechar a lista —
  deixar fora o que for inseguro e registrar o porquê.
