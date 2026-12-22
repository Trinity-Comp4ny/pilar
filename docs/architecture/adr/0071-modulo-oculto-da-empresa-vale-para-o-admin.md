# ADR 0071: Módulo oculto da empresa vale também para o admin

**Data:** 2026-12-22
**Status:** Accepted

## Contexto

O [ADR 0066](./0066-modulos-ocultos-por-usuario-lista-de-exclusao.md) dizia que o admin nunca é restringido. Com o
onboarding da [SPEC 194](../../specs/194-onboarding-que-monta-o-aplicativo.md), o dono diz o que o negócio faz e o menu
se ajusta. Como o dono é admin, a escolha não mudaria nada justamente para ele.

## Decisão

1. A lista da **empresa** (`empresas.modulos_ocultos`) vale para todos do escritório, inclusive o admin.
2. A lista **individual** (`profiles.modulos_ocultos`) continua sem valer para o admin.
3. `ultra_admin` continua sem restrição.
4. O admin sempre alcança Configurações → Módulos, que não pertence a nenhum módulo, para mostrar de novo.

## Consequências

- Supera só o item 4 do ADR 0066. Continua sendo gate de experiência, não de dados.
- Nenhuma empresa tinha módulo oculto na data da decisão: ninguém perde tela com a mudança.
