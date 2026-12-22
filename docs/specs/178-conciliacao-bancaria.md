# SPEC: Conciliação bancária

**Data:** 2026-12-22  
**Status:** Em implementação  
**Autor:** Matheus (protótipo V3) e Claude  
**Módulo:** financeiro

## Problema

Quem cuida do financeiro abre o banco numa aba e a Pilar na outra e dá baixa linha por linha. O que
escapa vira parcela "atrasada" que já foi paga, ou saldo que não bate com o banco.

## Objetivo

Importar o extrato e receber cada movimentação já com o lançamento correspondente. A pessoa confere
o que é claro em lote, escolhe só quando há dúvida e resolve o que ficou sem par.

**Fora de escopo:** Open Finance e saldo ao vivo, movimentar dinheiro, conciliar conta de obra (tem
extrato próprio), conciliar fatura de cartão item a item. Um pagamento que cobre vários lançamentos
chegou na [SPEC 204](./204-pagamento-parcial-e-conciliacao-de-varios.md).

## Requisitos

1. Financeiro ganha a aba Conciliação, por conta bancária, com Preparadas, Sem par e Conciliadas.
2. Aceita OFX, CSV, planilha e PDF de até 5 MB e 1.000 movimentações. Só o PDF usa IA, para ler o
   texto. A procura do par é regra, sem IA.
3. Reimportar não duplica: arquivo igual na mesma conta é reconhecido pelo conteúdo, e período
   sobreposto só acrescenta o que é novo. Duas movimentações iguais no mesmo dia entram as duas.
4. É candidato o lançamento de mesmo tipo e mesmo valor que ainda não foi conciliado: em aberto com
   vencimento a até 45 dias, já baixado na conta a até 3 dias, ou transferência da conta a até 3 dias.
5. Par pronto é um só candidato, ou um só com a data a até 5 dias. Valores iguais em dúvida, ou o
   mesmo lançamento em duas movimentações, exigem escolha.
6. Conciliar dá baixa no lançamento que já existe, na data e na conta do extrato. Não cria nada.
7. O lote é uma transação: se um par deixou de valer, nenhuma baixa entra.
8. Sem par: a pessoa lança (receita ou despesa já efetivada) ou deixa de fora com o motivo.
9. Tudo registra quem decidiu e quando, e pode ser desfeito um a um. Desfazer devolve o lançamento ao
   que era e exclui o que nasceu do extrato.

- **Segurança / RLS:** `extrato_importacoes` e `extrato_movimentos` só com leitura, por empresa e para
  quem vê o financeiro. A escrita passa pelas RPCs, que recusam app externo.
- **Multi-tenant:** `empresa_id` em toda leitura e escrita.

## Critérios de aceite

- [x] Dado o mesmo arquivo de novo, então nenhuma movimentação se repete e a tela diz quando ele entrou.
- [x] Dadas duas parcelas iguais, então o lote não as inclui e a pessoa escolhe.
- [x] Dado um lote com um par inválido, então nada é gravado.
- [x] Dada uma conciliação, então o número de lançamentos não muda.
- [x] Dado o desfazer, então status, data e conta voltam ao que eram.
- [x] Dado quem não vê o financeiro ou outra empresa, então nada aparece nem pode ser decidido.

## Dados e contratos

- Migration `20261259000000_conciliacao_bancaria.sql`.
- RPCs: `extrato_importar`, `extrato_fila`, `extrato_conciliar`, `extrato_lancar`, `extrato_ignorar`,
  `extrato_desfazer`.
- Prova: `supabase/tests/conciliacao_bancaria.sql`, `Conciliacao.test.tsx`, `conciliacao.test.ts`.
