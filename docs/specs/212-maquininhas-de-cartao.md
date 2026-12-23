# SPEC 212: Maquininhas de cartão

**Data:** 2026-12-23
**Status:** Implementada
**Módulo:** financeiro, propostas

## Problema

Quem vende no cartão registra R$ 1.000 e vê R$ 965 no banco. A Pilar não sabia a taxa nem o prazo, então o saldo não
batia, a conciliação não achava a venda e ninguém via quanto as taxas custam no mês.

## O que muda

1. **Carteira.** Cadastro da maquininha: nome, conta em que o dinheiro cai, taxa e prazo do débito, taxa do crédito por
   número de parcelas, prazo do crédito e como recebe a venda parcelada (mês a mês ou tudo de uma vez). As taxas de cartão
   já digitadas em Propostas entram prontas.
2. **Receita no cartão.** Escolher a maquininha mostra na hora quanto o cliente paga, a taxa, quanto sobra e quando cai.
3. **Registro.** A receita fica com o valor cheio. A taxa entra como despesa ligada a ela, em "Taxas de cartão".
4. **Conciliação.** A venda é procurada pelo que cai no banco (valor menos taxa).
5. **Propostas.** A calculadora de margem lista as maquininhas cadastradas.

## Regras

- A data informada é a da venda e vira a competência. O vencimento é a data da venda mais o prazo.
- Mês a mês: uma receita por parcela, a primeira no prazo e as outras a cada 30 dias. De uma vez: uma receita só. Nos dois
  casos a taxa é a do número de parcelas do cliente.
- A venda guarda a taxa do dia. Mudar o cadastro ou excluir a maquininha não altera venda lançada. Na edição, a taxa só é
  refeita se mudar a maquininha, a forma ou as parcelas.
- A taxa não se edita, paga ou exclui sozinha: acompanha a receita, inclusive no recebimento parcial, na recorrência, na
  conciliação e no desfazer. Categoria e observação dela são livres.
- A taxa não gera lembrete de conta a pagar.
- Na conciliação de vários, a venda com taxa não absorve diferença.

## Modelo de dados

`20261293000000_maquininhas.sql`: tabela `maquininhas` (por empresa e para quem vê o Financeiro); em `receitas`,
`maquininha_id`, `maquininha_parcelas`, `maquininha_taxa_pct` e `taxa_maquininha` (calculada); em `despesas`,
`taxa_de_receita_id`. Gatilhos mantêm a despesa igual à receita, para todo caminho que mexe na receita levar a taxa junto.

## Critérios de aceite

- [x] Dada uma venda de R$ 1.000 com taxa de 3,5%, então a receita é de R$ 1.000, a despesa de R$ 35 e, ao receber, a conta
      sobe R$ 965.
- [x] Dado receber, desfazer, editar, excluir ou restaurar a receita, então a taxa acompanha.
- [x] Dada uma venda em 3x, então são três depósitos ou um, conforme a maquininha.
- [x] Dado o crédito de R$ 965 no extrato, então a conciliação aponta a venda.
- [x] Dada a mudança da taxa no cadastro, então venda já lançada não muda.
- [x] Dado quem não vê o Financeiro ou é de outra empresa, então não lê nem cadastra.

Prova: `supabase/tests/maquininhas.sql`, `maquininha.test.ts`, `LancamentoFormDialog.test.tsx`,
`MaquininhaFormDialog.test.tsx`, `Carteira.test.tsx`.
Telas: [antes e depois](../design/antes-depois/financeiro-maquininhas/README.md).

## Fora de escopo

Integração com a operadora, prazo em dias úteis, taxa por bandeira, antecipação avulsa, taxa no rateio de centro de custo
e dividir em meses uma venda já lançada.
