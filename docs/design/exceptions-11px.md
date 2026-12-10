# Exceções de 11px — Q6 (piso tipográfico)

Regra (brand/typography.md §4): 11px só para **rótulo em caixa-alta com peso ≥ 500 e tracking ≥ +0,04em** (selo, eyebrow). Todo o resto subiu para `text-xs` (12px); 10px e 10,5px não existem em lugar nenhum.

Total: **40 exceções** em **27 arquivos**. Todas usam `text-[11px]` com `uppercase` + `font-medium`/`font-semibold` + `tracking-wider`/`tracking-widest`/`tracking-[0,08–0,16em]`.

## Supressão no lint

O novo bloco do `eslint.config.js` reprova `text-[11px]` em `error`. Cada arquivo abaixo precisa da contagem correspondente somada ao `no-restricted-syntax` dele em `eslint-suppressions.json` (mecanismo já usado pelo bloco ADR 0008; rode `npm run lint:prune` ao corrigir uma exceção). Arquivos de `apps/marketing/` ainda não têm entrada — precisam de entrada nova.

| Arquivo | Exceções de 11px (supressão a somar) |
|---|---|
| `apps/marketing/src/components/InicioAssistidoSection.tsx` | 1 |
| `apps/marketing/src/components/LandingHeader.tsx` | 2 |
| `apps/marketing/src/components/hero/SceneChrome.tsx` | 1 |
| `apps/marketing/src/pages/Blog.tsx` | 2 |
| `apps/marketing/src/pages/BlogArtigo.tsx` | 3 |
| `apps/marketing/src/pages/Catalogo.tsx` | 1 |
| `apps/marketing/src/pages/ComparativoPage.tsx` | 1 |
| `apps/marketing/src/pages/Faq.tsx` | 2 |
| `apps/marketing/src/pages/Ferramentas.tsx` | 1 |
| `apps/marketing/src/pages/ModulePage.tsx` | 2 |
| `apps/marketing/src/pages/PublicoPage.tsx` | 3 |
| `src/components/AppSidebar.tsx` | 2 |
| `src/components/calendario/CalendarioSidebar.tsx` | 2 |
| `src/components/obras/RelatorioOrcadoRealizado.tsx` | 1 |
| `src/components/settings/panels/PagamentoPanel.tsx` | 1 |
| `src/pages/billing/components/StatusBadge.tsx` | 1 |
| `src/pages/checkout/components/CheckoutForm.tsx` | 1 |
| `src/pages/comprar-tokens/index.tsx` | 1 |
| `src/pages/financeiro/components/LancamentoFormDialog.tsx` | 2 |
| `src/pages/inicio/painel/SeletorWidget.tsx` | 1 |
| `src/pages/obras/components/FisicoFinanceiroGrade.tsx` | 1 |
| `src/pages/obras/components/ObraOrcadoRealizado.tsx` | 1 |
| `src/pages/obras/components/cronograma/CronogramaGantt.tsx` | 3 |
| `src/pages/obras/components/cronograma/CronogramaLista.tsx` | 1 |
| `src/pages/planos/components/PlanCard.tsx` | 1 |
| `src/pages/projetos/components/CronogramaColunaProjetos.tsx` | 1 |
| `src/pages/projetos/components/CronogramaTab.tsx` | 1 |

## Lista (uma por ocorrência)

### `apps/marketing/src/components/InicioAssistidoSection.tsx:18` — `text-[11px]` → `text-[11px] (mantido)`

```
"mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/components/LandingHeader.tsx:299` — `text-[10.5px]` → `text-[11px]`

```
"px-3.5 pt-2.5 pb-1.5 text-[10.5px] font-medium uppercase tracking-[0.16em] text-ink-muted"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/components/LandingHeader.tsx:342` — `text-[10.5px]` → `text-[11px]`

```
"px-3.5 pt-4 pb-1.5 text-[10.5px] font-medium uppercase tracking-[0.16em] text-ink-muted"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/components/hero/SceneChrome.tsx:166` — `text-[10px]` → `text-[11px]`

```
"px-3 pt-1 text-[10px] font-medium uppercase tracking-wider text-black/60"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/pages/Blog.tsx:93` — `text-[11px]` → `text-[11px] (mantido)`

```
"mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-ink/55"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/pages/Blog.tsx:117` — `text-[11px]` → `text-[11px] (mantido)`

```
"mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-ink/50"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/pages/BlogArtigo.tsx:138` — `text-[11px]` → `text-[11px] (mantido)`

```
"mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-ink/55"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/pages/BlogArtigo.tsx:164` — `text-[11px]` → `text-[11px] (mantido)`

```
"mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-ink/50"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/pages/BlogArtigo.tsx:194` — `text-[11px]` → `text-[11px] (mantido)`

```
"mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-ink/50"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/pages/Catalogo.tsx:121` — `text-[10.5px]` → `text-[11px]`

```
"mb-1.5 text-[10.5px] font-medium uppercase tracking-[0.16em] text-ink-muted"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/pages/ComparativoPage.tsx:72` — `text-[11px]` → `text-[11px] (mantido)`

```
"grid grid-cols-[1.3fr_1fr_1fr] bg-paper-alt text-[11px] font-medium uppercase tracking-widest text-ink-muted"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/pages/Faq.tsx:105` — `text-[10px]` → `text-[11px]`

```
"text-[10px] uppercase tracking-[0.14em] text-ink-muted font-medium mb-4"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/pages/Faq.tsx:116` — `text-[10px]` → `text-[11px]`

```
"text-[10px] uppercase tracking-[0.14em] text-ink-muted font-medium mb-4"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/pages/Ferramentas.tsx:261` — `text-[11px]` → `text-[11px] (mantido)`

```
"mb-5 text-[11px] font-medium uppercase tracking-[0.16em] text-ink/55"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/pages/ModulePage.tsx:175` — `text-[10.5px]` → `text-[11px]`

```
"mb-3 text-[10.5px] font-medium uppercase tracking-[0.16em] text-ink-muted"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/pages/ModulePage.tsx:224` — `text-[11px]` → `text-[11px] (mantido)`

```
"mb-3 text-[11px] font-medium uppercase tracking-[0.16em] text-ink-muted"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/pages/PublicoPage.tsx:103` — `text-[11px]` → `text-[11px] (mantido)`

```
"mb-3 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-ink/55"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/pages/PublicoPage.tsx:172` — `text-[11px]` → `text-[11px] (mantido)`

```
"mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-ink/50"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `apps/marketing/src/pages/PublicoPage.tsx:217` — `text-[11px]` → `text-[11px] (mantido)`

```
"mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-ink/50"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/components/AppSidebar.tsx:447` — `text-[10px]` → `text-[11px]`

```
"px-3 pt-1 text-[10px] font-medium uppercase tracking-wider text-black/35"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/components/AppSidebar.tsx:487` — `text-[10px]` → `text-[11px]`

```
"px-3 pt-1 text-[10px] font-medium uppercase tracking-wider text-black/35"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/components/calendario/CalendarioSidebar.tsx:48` — `text-2xs` → `text-[11px]`

```
"text-2xs font-medium uppercase tracking-[0.08em] text-muted-foreground mb-1.5"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/components/calendario/CalendarioSidebar.tsx:58` — `text-2xs` → `text-[11px]`

```
"text-2xs font-medium uppercase tracking-[0.08em] text-muted-foreground"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/components/obras/RelatorioOrcadoRealizado.tsx:48` — `text-[10px]` → `text-[11px]`

```
"border-b bg-muted/40 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/components/settings/panels/PagamentoPanel.tsx:85` — `text-2xs` → `text-[11px]`

```
"inline-flex items-center px-2.5 py-1 rounded-full text-2xs font-medium uppercase tracking-wider bg-brand text-ink"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/pages/billing/components/StatusBadge.tsx:24` — `text-2xs` → `text-[11px]`

```
"inline-flex items-center px-2.5 py-1 rounded-full text-2xs font-medium uppercase tracking-wider border"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/pages/checkout/components/CheckoutForm.tsx:323` — `text-2xs` → `text-[11px]`

```
"text-2xs font-medium text-ink-disabled uppercase tracking-wider"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/pages/comprar-tokens/index.tsx:313` — `text-2xs` → `text-[11px]`

```
"text-2xs font-medium text-ink-disabled uppercase tracking-wider"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/pages/financeiro/components/LancamentoFormDialog.tsx:321` — `text-3xs` → `text-[11px]`

```
"text-3xs font-semibold uppercase tracking-wider text-muted-foreground"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/pages/financeiro/components/LancamentoFormDialog.tsx:406` — `text-3xs` → `text-[11px]`

```
"text-3xs font-semibold uppercase tracking-wider text-muted-foreground"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/pages/inicio/painel/SeletorWidget.tsx:120` — `text-2xs` → `text-[11px]`

```
"mb-2 text-2xs font-medium uppercase tracking-[0.08em] text-ink-muted"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/pages/obras/components/FisicoFinanceiroGrade.tsx:175` — `text-[10px]` → `text-[11px]`

```
"border-b bg-muted/30 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/pages/obras/components/ObraOrcadoRealizado.tsx:164` — `text-[10px]` → `text-[11px]`

```
"mt-3 border-b bg-muted/30 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/pages/obras/components/cronograma/CronogramaGantt.tsx:274` — `text-3xs` → `text-[11px]`

```
"text-3xs font-semibold uppercase tracking-wider text-muted-foreground"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/pages/obras/components/cronograma/CronogramaGantt.tsx:353` — `text-3xs` → `text-[11px]`

```
"flex h-8 items-center border-b border-t-2 px-3 text-3xs font-semibold uppercase tracking-wider text-muted-foreground"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/pages/obras/components/cronograma/CronogramaGantt.tsx:356` — `text-3xs` → `text-[11px]`

```
"flex h-8 items-center border-b px-3 text-3xs font-semibold uppercase tracking-wider text-muted-foreground"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/pages/obras/components/cronograma/CronogramaLista.tsx:102` — `text-3xs` → `text-[11px]`

```
"text-3xs font-semibold uppercase tracking-wider text-muted-foreground"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/pages/planos/components/PlanCard.tsx:33` — `text-3xs` → `text-[11px]`

```
"absolute -top-3 left-1/2 -translate-x-1/2 bg-brand text-ink text-3xs uppercase tracking-widest font-semibold px-3 py-1 rounded-full"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/pages/projetos/components/CronogramaColunaProjetos.tsx:54` — `text-3xs` → `text-[11px]`

```
"text-3xs font-semibold text-muted-foreground uppercase tracking-wider"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.

### `src/pages/projetos/components/CronogramaTab.tsx:391` — `text-3xs` → `text-[11px]`

```
"text-3xs font-semibold text-muted-foreground uppercase tracking-wider"
```

Rótulo em caixa-alta, peso >=500 e tracking >=+0,04em — única exceção de 11px do typography.md §4.
