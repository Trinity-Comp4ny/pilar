# SPEC 218: Medição de empreiteiro

**Data:** 2026-12-28
**Status:** Implementada
**Módulo:** Obras (Financeiro da obra)

## Problema

O empreiteiro cobra por serviço executado ("80 m² de reboco") e o escritório paga pela palavra dele. O diário já guarda o
que foi medido no canteiro, mas ninguém compara os dois antes de lançar a despesa.

## Requisitos

1. No Financeiro da obra, o cartão **Medições de empreiteiro** lista o que foi cobrado: empreiteiro, serviço, quantidade,
   valor por unidade e até que dia vale a medição.
2. Cada cobrança mostra a comparação com o diário: confere, cobrou a mais (e quanto) ou o diário não mediu o serviço.
3. A conta usa o diário **até a data da medição** e desconta o que já foi aprovado para o mesmo serviço.
4. **Conferir** abre a comparação e sugere a quantidade a pagar: o menor entre o cobrado e o diário. O escritório pode
   mudar.
5. Só a aprovação lança a despesa na conta da obra, com a taxa de administração. A diferença avisa, mas não bloqueia.
6. Desfazer a aprovação, ou excluir a despesa no extrato, devolve a medição para conferência.
7. Precisa de acesso a Obras e ao Financeiro, como o resto da conta da obra.

## Decisões

- **Uma medição por serviço.** Quem cobra três serviços vira três linhas, cada uma conferida sozinha.
- **O já aprovado conta de qualquer empreiteiro.** O diário não diz quem executou; separar por empreiteiro deixaria pagar
  duas vezes o mesmo metro.
- **O serviço é casado pelo nome e pela unidade**, sem diferenciar maiúsculas, espaços e "m²" de "m2". Nome diferente não
  casa: por isso o formulário oferece os serviços que o diário já mediu.
- **Aprovada é a que tem despesa.** Sem coluna de status, a lista e a conta da obra não podem se contradizer.
- **Fica fora:** retenção, adiantamento, contrato de empreitada e acesso do empreiteiro.

## Dados

- `obra_medicao_empreiteiro`: RLS por empresa, `can_view_financeiro()` e Obras. As colunas da aprovação não são graváveis
  pelo app. Entra na exportação de dados da empresa.
- `rpc_obra_medicao_aprovar`: trava a linha, guarda quanto o diário mostrava e chama `rpc_obra_despesa_salvar`.
- Gatilho em `obra_conta_lancamento` que reabre a medição quando a despesa é excluída.

## Testes

`supabase/tests/medicao_de_empreiteiro.sql`, `obras/lib/medicaoEmpreiteiro.test.ts` e
`obras/components/MedicoesEmpreiteiro.test.tsx`.
