# Regras de design da Pilar (R1–R38)

Detalhe completo das regras que o [`SKILL.md`](../../SKILL.md) resume. Fontes:
posts do @memorisely e da base Programming (ver
[`base-conhecimento-programming.md`](base-conhecimento-programming.md)).

Em caso de conflito, vale o [`PILAR_DESIGN_SYSTEM.md`](PILAR_DESIGN_SYSTEM.md)
(o DS) e a decisão mais recente do DS §13.

## Como ler o status

Status em `staging` no commit `4d10375a` (10/12/2026).

- **Aplicada / Parcial / Documentada / Decidida:** vem da auditoria de 10/12/2026
  e do log do DS §13.
- **Conferido:** o ponto foi checado por busca no código nesta passada.
- **Não verificado nesta passada:** nada foi checado no código agora.

## Índice

| Regra                                                | Essência                                      | Status                  |
| ---------------------------------------------------- | --------------------------------------------- | ----------------------- |
| [R1](#r1--hierarquia-111)                            | Um dado principal, um secundário, um contexto | Aplicada                |
| [R2](#r2--redesign-em-5-mudanças-com-porquê)         | Redesign em 5 mudanças com porquê             | Parcial                 |
| [R3](#r3--toda-decisão-tem-motivo-legível)           | Toda decisão tem motivo legível               | Parcial                 |
| [R4](#r4--escala-de-hero)                            | Escala de hero, só no site                    | Aplicada                |
| [R5](#r5--fonte-pela-anatomia)                       | Avaliar fonte pela anatomia                   | Parcial                 |
| [R6](#r6--ícone-na-altura-da-linha)                  | Ícone na altura da linha                      | Parcial                 |
| [R7](#r7--cor-da-marca-não-é-cor-de-ui)              | Cor da marca não é cor de UI                  | Aplicada                |
| [R8](#r8--modo-escuro-não-é-inversão)                | Modo escuro não é inversão                    | Decidida                |
| [R9](#r9--não-sobrecarregar-a-cor-da-marca)          | Um só elemento verde                          | Aplicada                |
| [R10](#r10--grade-de-4px)                            | Grade de 4px                                  | Aplicada                |
| [R11](#r11--raio-concêntrico)                        | Raio concêntrico                              | Parcial                 |
| [R12](#r12--menu-mobile-em-coluna-única)             | Menu mobile em coluna única                   | Aplicada                |
| [R13](#r13--tab-bar-só-navega)                       | Tab bar só navega                             | Parcial / decidida      |
| [R14](#r14--dropdown-é-a-assinatura-da-ia)           | Poucas opções viram chips                     | Parcial                 |
| [R15](#r15--formulário-por-decisões)                 | Formulário por decisões                       | Parcial                 |
| [R16](#r16--login-e-cadastro-juntos-social-primeiro) | Login e cadastro juntos                       | Parcial                 |
| [R17](#r17--largura-mínima-do-botão-primário)        | Botão primário com 120px no mínimo            | Aplicada                |
| [R18](#r18--cards-sem-fundo)                         | Cards sem fundo, só no site                   | Parcial                 |
| [R19](#r19--modal-com-verbo-e-substantivo)           | Modal com verbo e substantivo                 | Aplicada                |
| [R20](#r20--empty-state-com-personalidade)           | Empty state com personalidade                 | Parcial                 |
| [R21](#r21--carregamento-com-feedback-imediato)      | Feedback imediato de carregamento             | Aplicada                |
| [R22](#r22--fluxo-rolável-não-frame-fixo)            | Fluxo rolável                                 | Aplicada                |
| [R23](#r23--os-3-sinais-de-ia)                       | Os 3 sinais de IA                             | Aplicada (checklist)    |
| [R24](#r24--token-por-intenção)                      | Token por intenção                            | Aplicada                |
| [R25](#r25--skillmd-antes-de-gerar)                  | SKILL.md antes de gerar                       | Aplicada                |
| [R26](#r26--o-design-system-é-o-brief-da-ia)         | Design system é o brief da IA                 | Aplicada                |
| [R27](#r27--nome-base-propósito-tamanho-estado)      | Nome Base, Propósito, Tamanho, Estado         | Parcial                 |
| [R28](#r28--primitivos-e-semânticos)                 | Primitivos e semânticos                       | Parcial                 |
| [R29](#r29--uma-só-biblioteca-de-ícones)             | Uma só biblioteca de ícones                   | Aplicada                |
| [R30](#r30--três-tipos-de-transição)                 | Três tipos de transição                       | Parcial                 |
| [R31](#r31--card-de-conteúdo-vende-confiança)        | Card vende confiança                          | Aplicada                |
| [R32](#r32--sidebar-sem-painel-cinza)                | Sidebar sem painel cinza                      | Aplicada                |
| [R33](#r33--tab-bar-funcional)                       | Tab bar funcional                             | Aplicada                |
| [R34](#r34--formulário-de-senha)                     | Formulário de senha                           | Aplicada                |
| [R35](#r35--menor-tela-primeiro)                     | Menor tela primeiro                           | Documentada             |
| [R36](#r36--lista-com-marcadores)                    | Lista com marcadores                          | Documentada             |
| [R37](#r37--5-estados-do-botão)                      | 5 estados do botão                            | Aplicada                |
| [R38](#r38--acessibilidade-prática)                  | Acessibilidade prática                        | Aplicada (procedimento) |

---

## R1 — Hierarquia 1+1+1

- **Regra:** um dado primário (número grande), um secundário (linha
  escaneável) e um terciário (contexto). A tela pode ter um "momento wow".
- **Porquê:** um só número domina a leitura; o resto apoia sem competir.
- **Onde aplica:** app web. No dashboard, margem do mês grande; obras, prazo e
  custo na linha secundária; gráfico orçado × realizado como terciário. Também
  no card de obra.
- **Fonte:** <https://www.instagram.com/reel/Dcdgp2uO0a4/>
- **Status:** aplicada (DS §13, S7). Ressalva: nenhum selo ou "momento wow"
  evidenciado. Não verificado nesta passada.

## R2 — Redesign em 5 mudanças com porquê

- **Regra:** um redesign se prova em 5 mudanças pequenas, cada uma com motivo:
  navegação visível; legibilidade; avatar menor e mais respiro; alertas e busca
  na superfície; fotos reais.
- **Porquê:** mudança por componente, com antes e depois, é revisável; redesenho
  no escuro não é.
- **Onde aplica:** revisão de qualquer tela (app, portal e site).
- **Fonte:** <https://www.instagram.com/p/DPgsvT4jOgl/>
- **Status:** parcial. Só a mudança 1 está registrada como implementada; as
  outras 4 estavam documentadas no DS §13 (S7). Não verificado nesta passada.

## R3 — Toda decisão tem motivo legível

- **Regra:** não sobrecarregar a cor da marca; ícones em bloco para escanear;
  agrupar por decisões; raio fechado para unir inputs; superfícies sutis.
- **Porquê:** decisão sem motivo é decoração, e é o que faz a tela parecer
  gerada.
- **Onde aplica:** app web, em especial cadastro de obra e medição por blocos de
  decisão.
- **Fonte:** <https://www.instagram.com/reel/Dac7dyXMEWa/>
- **Status:** parcial. Falta um checklist de revisão por tela.

## R4 — Escala de hero

- **Regra:** título 64/72, 72/80 ou 80/96; corpo 16/24, 20/28 ou 24/32; botão
  14/20, 16/24 ou 18/28; label 10/16, 12/16 ou 14/16; espaço entre textos de
  24, 32 ou 40px. Usar os tokens fluidos `display`, `h1`–`h4` e `lead` com
  `clamp()`, com teto de `display` em 64px. O label 10/16 da fonte perde para o
  piso de 12px da Pilar.
- **Porquê:** escala fechada evita tamanhos arbitrários e mantém a hierarquia
  em qualquer largura.
- **Onde aplica:** **só no site.** Nunca transplantar para telas densas do app.
- **Fonte:** <https://www.instagram.com/reel/DDM7PIdgBf3/>
- **Status:** aplicada. Atenção: o piso mobile do `text-display` subiu de 27px
  para 44px e precisa de revisão no navegador. Não verificado nesta passada.

## R5 — Fonte pela anatomia

- **Regra:** avaliar uma fonte por altura-x, ascendentes e descendentes,
  contadores e kerning.
- **Porquê:** são os traços que decidem a legibilidade.
- **Onde aplica:** método para avaliar uma eventual fonte display. A fonte do
  produto já está decidida (Geist em título, Inter na UI): não trocar.
- **Fonte:** <https://www.instagram.com/reel/DfSLyVguSzO/>
- **Status:** parcial (só documentada).

## R6 — Ícone na altura da linha

- **Regra:** ícone 20×20 com texto de line-height 20px, gap de 8px, alinhado à
  keyline da esquerda.
- **Porquê:** ícone com tamanho solto desalinha a linha e é um dos sinais de
  tela gerada (R23).
- **Onde aplica:** app web e portal: sidebar, menus e listas.
- **Fontes:** <https://www.instagram.com/reel/DOGj5_PjAJd/> e
  <https://www.instagram.com/reel/DfrbqRcuKQY/>
- **Status:** parcial. Sidebar feita; demais listas e menus não verificados um a
  um. Ver DS §4, "Ícone amarrado à altura de linha".

## R7 — Cor da marca não é cor de UI

- **Regra:** quando a cor da marca não passa no contraste, escurecê-la ou criar
  uma complementar que passe.
- **Porquê:** `#A4EC86` como texto sobre claro dá cerca de 1,4:1. Por isso
  texto e ação verde usam `#366B1F`.
- **Onde aplica:** app web, portal e site.
- **Fontes:** <https://www.instagram.com/reel/DTcn97dDLJx/> e
  <https://www.instagram.com/reel/DLkszkQNxgW/>
- **Status:** aplicada. Conferido: os usos de `text-brand` que a auditoria
  apontava como pendentes estão sobre fundo escuro, onde o verde pode ficar:
  `src/pages/Signup.tsx` (ícones no painel `bg-black`),
  `apps/marketing/src/components/agents/AgentDemo.tsx` (dentro da seção
  `bg-ink`) e `BentoSection.tsx` (cartão `bg-ink`). O link "ver mais" de
  `FilaCotacoesPendentes` não tem mais objeto: o componente saiu no commit
  `7a0774df` (02/12/2026), de propósito.

## R8 — Modo escuro não é inversão

- **Regra:** o fundo é o tom mais escuro e a elevação clareia a superfície.
  Nunca inverter as cores do modo claro.
- **Porquê:** a inversão quebra a hierarquia de elevação e o contraste.
- **Onde aplica:** guardada para quando houver modo escuro, que será um projeto
  próprio.
- **Fontes:** <https://www.instagram.com/reel/DZIGUvwspHH/> e
  <https://www.instagram.com/reel/DIjMqaPNRZe/>
- **Status:** decidida (o produto não tem modo escuro).

## R9 — Não sobrecarregar a cor da marca

- **Regra:** um só elemento verde por tela ou seção: o número, o selo ou o
  botão, nunca os três juntos.
- **Porquê:** a cor só guia o olho quando é rara.
- **Onde aplica:** app web, portal e site.
- **Fonte:** <https://www.instagram.com/reel/Dac7dyXMEWa/>
- **Status:** aplicada. Não verificado nesta passada.

## R10 — Grade de 4px

- **Regra:** todo espaçamento é múltiplo de 4 (4, 8, 12, 16, 24, 32). Um valor
  repetido vale mais que vários próximos.
- **Porquê:** ritmo consistente sem decidir caso a caso.
- **Onde aplica:** app web, portal e site.
- **Fonte:** <https://www.instagram.com/reel/DV_EfgODCHn/>
- **Status:** aplicada. Não verificado nesta passada.

## R11 — Raio concêntrico

- **Regra:** raio externo = raio interno + padding (12+8=20, 16+20=36,
  20+24=44, 24+32=56). Só em elementos aninhados; card isolado não muda.
- **Porquê:** raios que não são concêntricos deixam a borda com espessura
  visualmente irregular.
- **Onde aplica:** app web e portal, nos pares aninhados.
- **Fonte:** <https://www.instagram.com/reel/DZ9_00lsxzQ/>
- **Status:** parcial. Decisão Q9: painéis internos em `rounded-none` em vez de
  levar o modal global a 36px; o modal segue `rounded-lg`.

## R12 — Menu mobile em coluna única

- **Regra:** uma coluna só, com grupos e títulos de seção (Obras, Financeiro,
  Documentos).
- **Porquê:** grade de duas colunas dificulta escanear.
- **Onde aplica:** portal e app no celular.
- **Fonte:** <https://www.instagram.com/reel/De1pXNDuNLs/>
- **Status:** aplicada (`MoreSheet` e `BottomNav` já eram coluna única, DS §13
  S10).

## R13 — Tab bar só navega

- **Regra:** nada de ação na tab bar. Ação no centro só se for uma ação única,
  com rótulo inequívoco e sempre a mesma. "+" flutuante ambíguo é o erro.
- **Porquê:** quem toca numa aba espera ir a um lugar (Lei de Jakob).
- **Onde aplica:** app no celular e portal.
- **Fonte:** <https://www.instagram.com/reel/DfZpL5pOHc1/>
- **Status:** parcial, com decisão. O `MobileFab` (44px, verde) é desvio
  documentado (SPEC 134); não trocar por aba central sem teste.

## R14 — Dropdown é a assinatura da IA

- **Regra:** até 5 opções viram rádio ou chips visíveis com uma pergunta clara
  (`EscolhaChips` ou `RadioGroup`); multi-seleção vira chips; dropdown só para
  listas longas.
- **Porquê:** opção visível se escolhe com um toque e sem abrir nada.
- **Onde aplica:** formulários do app e do portal.
- **Fontes:** <https://www.instagram.com/reel/DfPNYuGuFE_/> e
  <https://www.instagram.com/reel/DVq4WgLDNEs/>
- **Status:** parcial. Obra e medição migrados (PR #1201), depois projeto,
  lançamento e pessoa (PR #1209). Conferido: 98 arquivos `.tsx` de produção em
  `src/` ainda importam `ui/select`. Inventário em
  [`inventario-selects.md`](inventario-selects.md).

## R15 — Formulário por decisões

- **Regra:** agrupar por decisões, não por campos, com blocos titulados. Obra:
  Situação, Cobrança, Localização, Vínculos, Prazos. Medição: O dia, Condições
  do dia.
- **Porquê:** a pessoa decide um assunto de cada vez.
- **Onde aplica:** formulários do app.
- **Fonte:** <https://www.instagram.com/reel/Dac7dyXMEWa/>
- **Status:** parcial. Os demais formulários não foram reagrupados.

## R16 — Login e cadastro juntos, social primeiro

- **Regra:** login e cadastro na mesma tela, login social em destaque (Google
  via Supabase, `redirectTo` no próprio domínio), sem pedir dado desnecessário
  no primeiro acesso.
- **Porquê:** o login é o primeiro contato de confiança.
- **Onde aplica:** app web.
- **Fonte:** <https://www.instagram.com/reel/DMh8RTBtCIN/>
- **Status:** parcial. Conferido: `Login.tsx` e `Signup.tsx` redirecionam para
  `${window.location.origin}/auth/callback`. Login e cadastro seguem em rotas
  separadas; juntar é decisão de produto.

## R17 — Largura mínima do botão primário

- **Regra:** botão primário com no mínimo 120px
  (`--button-primary-min-width`). Par lado a lado nunca desalinhado; no celular
  apertado o par empilha em vez de encolher.
- **Porquê:** botão estreito demais perde peso e alvo de toque.
- **Onde aplica:** app web e portal.
- **Fonte:** <https://www.instagram.com/reel/DVLgnrzjLuI/>
- **Status:** aplicada. Conferido: token em `tokens.css`, exposto em
  `tailwind.config.ts` e usado em `button.tsx`.

## R18 — Cards sem fundo

- **Regra:** grade de conteúdo sem fundo nem borda, com feedback no hover.
- **Porquê:** o conteúdo vira o protagonista.
- **Onde aplica:** **só grade de conteúdo do site, como teste. Nunca painel de
  tela de produto**, que pede card limpo com borda.
- **Fonte:** <https://www.instagram.com/reel/DVGNP6eDNr3/>
- **Status:** parcial, escopo decidido. A BentoSection foi mantida (DS §13,
  Q10).

## R19 — Modal com verbo e substantivo

- **Regra:** título como "Excluir obra?", uma frase dizendo o que será apagado,
  botões "Cancelar" e "Excluir obra", ação destrutiva como primário. Nunca "Are
  you sure?".
- **Porquê:** o botão precisa dizer o que vai acontecer sem a pessoa reler.
- **Onde aplica:** toda exclusão, via `ConfirmDialog` (com `confirmDisabled` e
  `children`).
- **Fontes:** <https://www.instagram.com/reel/DfCUEZhuEHR/> e
  <https://www.instagram.com/reel/DUGQykGjBMI/>
- **Status:** aplicada. Conferido: `<AlertDialogContent` só aparece em
  `ConfirmDialog.tsx`. Ressalva de copy: "Confirmar conclusão" e
  "Justificativa de atraso obrigatória" seguem como estão porque os testes
  conferem o texto; renomear é decisão de copy do Matheus.

## R20 — Empty state com personalidade

- **Regra:** `EmptyState` oficial, com copy que ensina a primeira ação; ícone 3D
  de argila com movimento sutil. Nunca parágrafo "Nenhum…" solto nem vazio
  montado à mão. O ícone é ilustração de UI e pode ser gerado; não é foto.
- **Porquê:** a tela vazia é o primeiro uso, e precisa dizer o que fazer.
- **Onde aplica:** app web e portal.
- **Fonte:** <https://www.instagram.com/reel/DZFZBEjMxLV/>
- **Status:** parcial. `EmptyState` adotado em `PortalTimeline`,
  `ClienteDashboard` e `CampoHome`; falta a ilustração com movimento.

## R21 — Carregamento com feedback imediato

- **Regra:** `Skeleton` onde o formato é conhecido, `PageLoader` onde não é;
  erro de carga sempre com "Tentar de novo"; nunca tela branca parada, nunca véu
  e esqueleto em sequência para o mesmo dado; `Loader2` e `animate-spin`
  banidos.
- **Porquê:** tela parada parece quebrada.
- **Onde aplica:** app web e portal.
- **Fonte:** <https://www.instagram.com/reel/CksnBIkDVfV/>
- **Status:** aplicada (PR #1201: CampoHome e Propostas). Conferido: nenhum
  `Loader2` nem `animate-spin` em `.tsx` de produção em `src/`.

## R22 — Fluxo rolável, não frame fixo

- **Regra:** estender a altura e desenhar o fluxo completo; dialog com `92dvh`.
- **Porquê:** o portal no celular é a tela mais usada fora do escritório.
- **Onde aplica:** portal do cliente e app no celular.
- **Fonte:** <https://www.instagram.com/reel/DVyk4m-DBp4/>
- **Status:** aplicada (DS §13, S10). Não verificado nesta passada.

## R23 — Os 3 sinais de IA

- **Regra:** dropdown em tudo; ação na tab bar; ícone com tamanho fixo
  aleatório em vez de amarrado ao texto.
- **Porquê:** são os padrões que denunciam tela gerada sem revisão.
- **Onde aplica:** auditoria antes de publicar qualquer tela gerada por IA.
- **Fontes:** <https://www.instagram.com/reel/DfPNYuGuFE_/>,
  <https://www.instagram.com/reel/DfZpL5pOHc1/> e
  <https://www.instagram.com/reel/DfrbqRcuKQY/>
- **Status:** aplicada como checklist (`SKILL.md` §10). As correções seguem R14
  (parcial), R13 (decidida) e R6 (parcial).

## R24 — Token por intenção

- **Regra:** `color.brand.primary`, `color.bg.surface`; nunca `green-500` ou
  `gray-200`. Estrutura: elemento, prioridade e estado.
- **Porquê:** o token diz para que serve, e a cor pode mudar sem caçar usos.
- **Onde aplica:** app web, portal e site.
- **Fontes:** <https://www.instagram.com/p/Deero9RDq1q/> e
  <https://www.instagram.com/p/DXHTyuxDF3w/>
- **Status:** aplicada (`tokens.css`, PR #1200).

## R25 — SKILL.md antes de gerar

- **Regra:** dar as regras à IA antes de ela construir.
- **Porquê:** corrigir depois custa mais que orientar antes.
- **Onde aplica:** toda geração de tela.
- **Fonte:** <https://www.instagram.com/p/Dd9DtCTjmsP/>
- **Status:** aplicada ([`SKILL.md`](../../SKILL.md)).

## R26 — O design system é o brief da IA

- **Regra:** a qualidade do que a IA produz depende do que ela recebe (exemplos
  citados: IBM Carbon, Vercel Geist).
- **Porquê:** sem contrato, a IA preenche com o padrão genérico.
- **Onde aplica:** toda geração de tela.
- **Fonte:** <https://www.instagram.com/reel/DYAKnS4MWef/>
- **Status:** aplicada (`SKILL.md` e DS §13).

## R27 — Nome Base, Propósito, Tamanho, Estado

- **Regra:** `button-primary-large-hover`, `card-obra-compact`,
  `input-text-error`. Nome descritivo primeiro, nunca "BTN".
- **Porquê:** o nome previsível se acha sem decorar.
- **Onde aplica:** componentes do código e do Figma.
- **Fonte:** <https://www.instagram.com/reel/DTaJeN0jELs/>
- **Status:** parcial. Documentada; renomeação no código não verificada nesta
  passada.

## R28 — Primitivos e semânticos

- **Regra:** no Figma Variables, uma coleção "Primitives" (neutros) e uma
  semântica por uso, com modos Light e Dark ligados aos primitivos.
- **Porquê:** separa a paleta da intenção.
- **Onde aplica:** Figma e `tokens.css`.
- **Fonte:** <https://www.instagram.com/reel/DTswcwuDGJU/>
- **Status:** parcial. Lado código aplicado; lado Figma só documentado (não
  verificável por código).

## R29 — Uma só biblioteca de ícones

- **Regra:** `lucide-react` em todo o código; sem `react-icons`; não desenhar
  ícone próprio. "Lucide em tudo" só é sinal de IA quando usado sem decisão.
- **Porquê:** traço e grade consistentes.
- **Onde aplica:** app web, portal e site.
- **Fonte:** <https://www.instagram.com/reel/DbDsv3GsToP/>
- **Status:** aplicada. Conferido: nenhum `react-icons` em `src/` nem em
  `apps/marketing/src/`.

## R30 — Três tipos de transição

- **Regra:** Contexto (trocar de aba ou filtrar), Drill (entrar no detalhe) e
  Continuidade (card que expande), com um só padrão de easing e timing.
- **Porquê:** o movimento explica de onde a tela veio.
- **Onde aplica:** app web e portal.
- **Fonte:** <https://www.instagram.com/reel/DV8TpwcDM4_/>
- **Status:** parcial. Tipologia documentada; easing e timing únicos não
  verificados nesta passada.

## R31 — Card de conteúdo vende confiança

- **Regra:** preço visível; dado de confiança (margem, prazo) à direita, leitura
  em F; títulos empilhados, texto e legenda curtos, secundário em cinza mais
  claro, sem botões desnecessários, cantos arredondados, sombra suave.
- **Porquê:** a pessoa decide pelo card, antes de abrir.
- **Onde aplica:** card de obra (valor, etapa e status visíveis; margem e prazo
  à direita) e cards de recursos e planos do site, com preço visível.
- **Fontes:** <https://www.instagram.com/reel/C1sBIzKtPUV/> e
  <https://www.instagram.com/reel/DAaZKcFg6N5/>
- **Status:** aplicada no PR #1208. Conferido: `ObraCard` mostra "Orçado"
  compacto no rodapé e `ProjectCard` mostra "Margem X%" (só com acesso a
  financeiro e com a rentabilidade já calculada).

## R32 — Sidebar sem painel cinza

- **Regra:** trilho e painel no mesmo branco, só a borda separa; texto à
  esquerda; recolhível com tooltips nos dois estados; itens menos importantes
  junto ao avatar; selos com contraste AA.
- **Porquê:** menos superfície competindo com o conteúdo.
- **Onde aplica:** app web (desktop).
- **Fontes:** <https://www.instagram.com/reel/C_ke4-BgOtm/> e
  <https://www.instagram.com/reel/C6dbkakA9MO/>
- **Status:** aplicada no PR #1208 (trilho sem `bg-muted/50`; selo Ink sobre
  brand 12,4:1). Pendência: o selo "Em breve" em item de módulo (DS §13).

## R33 — Tab bar funcional

- **Regra:** rótulos em title case, nunca CAIXA ALTA; espaçamento uniforme;
  estado ativo claro; aba de perfil com avatar e bolinha de notificação; blur de
  fundo.
- **Porquê:** a tab bar é usada de relance.
- **Onde aplica:** app no celular.
- **Fonte:** <https://www.instagram.com/reel/C_aHJfNgxgs/>
- **Status:** aplicada no PR #1208 (blur de 16px; bolinha de novidades no avatar
  do `MoreSheet`). Pendências: aba de perfil dedicada e FAB central (DS §13).

## R34 — Formulário de senha

- **Regra:** mostrar e ocultar em todos os campos; rótulo sempre visível, nunca
  só o placeholder; requisitos com feedback em tempo real e medidor de força
  (Fraca a Excelente); botão em title case; "Esqueci a senha" no rodapé.
- **Porquê:** a pessoa corrige a senha enquanto digita, não depois do erro.
- **Onde aplica:** cadastro, reset e troca de senha (app e portal).
- **Fonte:** <https://www.instagram.com/reel/C7zCERdtyGB/>
- **Status:** aplicada no PR #1208. Conferido: `PasswordRequirements` /
  `PasswordStrengthIndicator` em `Signup`, `PasswordReset` e `TrocarSenhaForm`,
  entre outros. Pendência: título menor e alinhado nas telas de auth (DS §13).

## R35 — Menor tela primeiro

- **Regra:** desenhar primeiro para a menor tela (ex.: iPhone SE) e escalar.
- **Porquê:** escalar é mais fácil que consertar.
- **Onde aplica:** portal do cliente primeiro, depois o resto.
- **Fonte:** <https://www.instagram.com/reel/DCou06YgsgN/>
- **Status:** documentada (regra de desenho, não de código).

## R36 — Lista com marcadores

- **Regra:** um ícone por item; resumo de 3 a 4 palavras destacado com cor; cada
  item com no máximo 3 linhas.
- **Porquê:** a lista é lida na diagonal.
- **Onde aplica:** listas de recursos do site, instruções e checklists do app
  (ex.: documentos pendentes por etapa) e próximos passos do portal.
- **Fonte:** <https://www.instagram.com/reel/CeRTlg8jHU9/>
- **Status:** documentada. Referência aplicada: `PasswordRequirements`.
  Pendência: resumo colorido nas listas de planos do site (DS §13).

## R37 — 5 estados do botão

- **Regra:** Enabled (parece clicável; sombra é o sinal mais acessível), Hover
  (sombra maior e fundo), Pressed (sombra externa some, entra sombra interna),
  Focused (anel, obrigatório para teclado) e Disabled (sem sombra, com
  opacidade).
- **Porquê:** cada estado responde "posso clicar?" e "cliquei?".
- **Onde aplica:** app web e portal. Tokens `--shadow-btn`,
  `--shadow-btn-hover` e `--shadow-btn-pressed`; outline, ghost e link usam
  borda ou fundo, sem sombra.
- **Fonte:** <https://www.instagram.com/p/B_ZHN2zgPcZ/>
- **Status:** aplicada no PR #1208. Conferido: tokens em `tokens.css` e uso em
  `button.tsx`.

## R38 — Acessibilidade prática

- **Regra:** simular os 8 tipos de deficiência de visão de cores (em especial o
  verde e vermelho de margem e prazos); testar contra personas diferentes;
  anotar a ordem de foco dos formulários.
- **Porquê:** cor sozinha não carrega informação para todo mundo.
- **Onde aplica:** toda tela antes de publicar. Recurso citado na fonte:
  accessguide.io.
- **Fonte:** <https://www.instagram.com/reel/Cc8RVW7jaaK/>
- **Status:** aplicada como procedimento
  ([`checklist-acessibilidade.md`](checklist-acessibilidade.md), PR #1208). A
  simulação e a ordem de foco ainda precisam ser executadas por tela.
