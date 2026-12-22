# SPEC 204: Pagamento parcial, juros e conciliação de vários lançamentos

**Data:** 2026-12-22
**Status:** Implementada
**Módulo:** financeiro, projetos

## Problema

Cliente paga metade da parcela, fornecedor cobra juros, um Pix só quita três contas. A Pilar só sabia "pago" ou "não
pago" pelo valor cheio, então a pessoa editava o valor à mão e perdia o histórico, ou deixava a conta sem conciliar.

## O que muda

1. **Registrar pagamento** aceita parte do valor, juros, multa e desconto. O diálogo mostra quanto sai da conta e quanto
   fica em aberto. Continua valendo um toque para quem paga o valor cheio.
2. **Pagamento parcial.** O título fica com o que falta e aparece como "Parcial" (ou "Atrasado", se venceu), com o total de
   origem. O painel lista cada pagamento, com data, conta e ajuste. Excluir um pagamento devolve o valor ao título.
3. **Projeto.** A aba Pagamentos usa o mesmo diálogo.
4. **Conciliação de vários.** Uma movimentação pode apontar um ou mais lançamentos ("Já está lançado"), com busca. Se faltou
   dinheiro, a pessoa diz se o resto fica em aberto ou foi desconto. Se veio até 20% a mais, a diferença entra como juros.

## Regras

- Valor pago abate a dívida. Juros e multa somam no que sai da conta, desconto diminui, e nenhum dos três altera a dívida.
- No título em aberto vale sempre: valor de origem = o que falta + o que já foi abatido.
- Pagamento parcial não tem valor nem situação editáveis: exclui e registra de novo.
- Título já quitado não aceita excluir um parcial antigo: antes, reabre-se o título.
- Na conciliação, a soma dos itens tem que dar exatamente o valor do banco. A diferença vai para o lançamento que vence por
  último. Lançamento já baixado não absorve diferença. Tudo entra ou nada entra, e o desfazer reverte todos.
- Receber uma parte encerra a conferência do comprovante enviado pelo portal (SPEC 203), e o cliente pode mandar o do
  restante. Excluir o parcial devolve o comprovante para conferir.
- Se o saldo mudou desde que a tela abriu, o pagamento é recusado.

## Modelo de dados

A SPEC 150 previa uma tabela `lancamento_baixas`. Ficou diferente: cada pagamento parcial é um lançamento já pago, ligado ao
título por `baixa_de_id`. Motivo: cerca de 30 funções (caixa, relatórios, cobrança, projeto) somam `valor` por situação. Com
a tabela à parte, todas teriam que aprender a ler as baixas, e esquecer uma daria número errado. Assim nenhuma muda, e o
dinheiro recebido entra no dia e na conta certos.

- `20261280000000_pagamento_parcial.sql`: `baixa_de_id`, `juros`, `multa`, `desconto`; gatilhos que mantêm a regra do saldo;
  `rpc_registrar_pagamento`.
- `20261281000000_conciliacao_varios_lancamentos.sql`: `extrato_movimento_alvos` (só leitura, por empresa e para quem vê o
  Financeiro), `extrato_buscar_lancamentos`, `extrato_conciliar_varios`.

## Critérios de aceite

- [x] Dado um título de R$ 1.000, quando se pagam R$ 600, então ele fica com R$ 400 e o caixa recebe R$ 600 no dia.
- [x] Dado o parcial excluído, então o título volta a R$ 1.000.
- [x] Dados juros e desconto, então o caixa muda pelo valor movido e a dívida é quitada.
- [x] Dado um Pix que cobre dois lançamentos, então os dois são baixados na data e na conta do extrato.
- [x] Dado o desfazer da conciliação, então todos voltam ao que eram.
- [x] Dado quem não vê o Financeiro ou é de outra empresa, então não lê nem registra.

Prova: `supabase/tests/pagamento_parcial.sql`, `pagamento.test.ts`, `LancamentosTable.test.tsx`, `Conciliacao.test.tsx`.
Telas: [antes e depois](../design/antes-depois/financeiro-pagamento-parcial/README.md).

## Fora de escopo

Pagar parte da fatura do cartão, cálculo automático de juros por dia de atraso, exportar para Excel.
