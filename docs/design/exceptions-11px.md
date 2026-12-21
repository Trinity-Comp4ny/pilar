# Exceções de 11px — Q6 (piso tipográfico)

Regra (brand/typography.md §4): 11px só para **rótulo em caixa-alta com peso ≥ 500 e tracking ≥ +0,04em** (selo, eyebrow). Todo o resto subiu para `text-xs` (12px); 10px e 10,5px não existem em lugar nenhum.

Total: **38 exceções** em **26 arquivos**. Todas usam `text-[11px]` em rótulo em caixa-alta, com peso e tracking.

## Supressão no lint

O `eslint.config.js` reprova `text-[11px]`. As ocorrências abaixo estão congeladas em `eslint-suppressions.json`. Corrigiu uma? Rode `npm run lint:prune`.

| Arquivo | Ocorrências |
|---|---|
| `apps/marketing/src/components/InicioAssistidoSection.tsx` | 1 |
| `apps/marketing/src/components/hero/SceneChrome.tsx` | 1 |
| `apps/marketing/src/pages/Blog.tsx` | 2 |
| `apps/marketing/src/pages/BlogArtigo.tsx` | 3 |
| `apps/marketing/src/pages/Catalogo.tsx` | 1 |
| `apps/marketing/src/pages/ComparativoPage.tsx` | 1 |
| `apps/marketing/src/pages/Demonstracao.tsx` | 1 |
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
| `src/pages/planos/components/PlanCard.tsx` | 1 |
| `src/pages/projetos/components/CronogramaColunaProjetos.tsx` | 1 |
| `src/pages/projetos/components/CronogramaTab.tsx` | 1 |
