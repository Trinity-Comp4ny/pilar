# SPEC 224: Visão Geral do Financeiro

Status: aprovada em 30/12, em revisão (dezembro de 2026)

## Problema

A tela abria com o caixa de 8 semanas antes dos indicadores, num gráfico quase igual ao do fluxo financeiro.
As roscas não diziam a porcentagem, a legenda era difícil de ler e o top 5 repetia Lançamentos. Faltava ver
o que vence, o resultado de cada projeto, o saldo das contas e quem paga o escritório.

## O que muda

De cima para baixo:

1. **Indicadores**. A receber e A pagar dizem quanto já venceu.
2. **Fluxo financeiro** e **Pede sua ação**, lado a lado. O fluxo tem três abas:
   - _No período_: receitas, despesas e resultado. Com um mês só, abre os dias e a linha soma o resultado.
   - _Previsão_: o caixa das próximas 8 semanas (regras da SPEC 181).
   - _Margem_: do período, melhor e pior mês.
3. **Receitas** e **Despesas por categoria**: rosca com a lista ao lado, porcentagem e valor sempre à vista. As
   cinco maiores e "Outras". Apontar ou tocar destaca a fatia. "Ver detalhes" abre todas.
4. **A receber e a pagar por vencimento** e **Resultado por projeto**.
5. **Saldo por conta**, **Receita por cliente** e **Lançamentos recentes**.

Saem o top 5 de receitas e despesas e os gráficos "Em aberto" e "Performance".

## Regras (`financeiro_visao`)

- Vencimentos e saldo das contas são a posição de hoje; o resto segue o período da tela.
- O período usa a mesma data e o mesmo conjunto dos indicadores: inclui o que ainda não foi pago. Por isso a aba
  se chama "No período", e não "Realizado".
- Compra no cartão entra pela fatura nos vencimentos, uma vez só.
- Projetos: os cinco de maior movimento no período, do melhor resultado ao pior. A tela avisa quando há mais.
  Resultado é receita menos despesa ligada ao projeto; não inclui custo de equipe.
- Receita sem cliente aparece como "Sem cliente".
- Conta com saldo negativo aparece com o valor; sem porcentagem no cartão.
- A RLS decide o que entra: a função roda com a permissão de quem abre a tela.
- Falha desta consulta não derruba indicadores nem fluxo: só estes painéis pedem para tentar de novo.

## Fora de escopo

Conciliação, rateio de custo de equipe e projeção de vendas.
