# SPEC 181: Caixa das próximas 8 semanas e "Pede sua ação"

Status: implementada (dezembro de 2026). A [SPEC 224](./224-visao-geral-do-financeiro.md) mudou o lugar dos
dois blocos: ficam depois dos indicadores, e o caixa virou a aba "Previsão" do fluxo. As regras seguem valendo.

## Problema

A Visão Geral do Financeiro contava o que já passou. Faltava responder "vai faltar dinheiro?" e "o que
resolvo agora?".

## O que muda

A Visão Geral abre com dois blocos, antes dos indicadores do período:

- **Caixa das próximas 8 semanas**: saldo de hoje, menor saldo previsto com o dia, e entradas, saídas e saldo
  por semana.
- **Pede sua ação**: extrato por conferir, títulos vencidos e o que vence em 7 dias. Cada linha abre o
  lançamento. Substitui o cartão "Próximos vencimentos".

## Regras (`caixa_previsto`)

- Parte do saldo das contas e soma só o que já está lançado e em aberto, pela data de vencimento.
- Compra no cartão entra uma vez, pela fatura, com o que falta pagar.
- A pagar vencido conta hoje: ainda vai sair.
- A receber vencido fica fora da conta e a tela diz quanto é. Ninguém sabe quando entra.
- O menor saldo é o do pior dia, não o do fim da semana.
- Sem conta cadastrada, a tela pede a conta em vez de mostrar saldo zero.
- A RLS decide o que entra: a função roda com a permissão de quem abre a tela.

## Limites

Não prevê venda, reajuste nem despesa que ninguém lançou. Etapa de cobrança ainda não faturada também fica
fora; ela segue no gráfico "Em aberto".

A "Projeção de caixa" antiga (módulo dormente) não foi reativada: esta conta é nova e vive na Visão Geral.

## Fora de escopo

Margem por projeto do protótipo: depende do rateio de custo da equipe (Rentabilidade, dormente).
