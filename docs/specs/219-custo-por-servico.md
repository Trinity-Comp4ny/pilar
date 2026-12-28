# SPEC 219: Custo por serviço

**Data:** 2026-12-28
**Status:** Implementada
**Módulo:** Obras (Financeiro da obra e Visão geral)

## Problema

A obra já mostra o previsto e o gasto de cada serviço, mas não diz onde isso vai parar. Alvenaria 70% pronta com 81% do
dinheiro gasto ainda parece "dentro do orçado", e o estouro só aparece quando já aconteceu.

## Requisitos

1. No Financeiro da obra, o cartão **Custo por serviço** mostra, por serviço, quanto está pronto, quanto do previsto foi
   gasto e em quanto ele termina se o gasto seguir no ritmo de hoje.
2. O topo do cartão diz em quanto a obra inteira termina e quanto isso fica acima ou abaixo do previsto.
3. O que mais estoura vem primeiro.
4. O "Custo final projetado" da Visão geral usa a mesma conta: os dois lugares mostram o mesmo número.
5. Sem previsto, o cartão explica onde preencher. Se alguma parte não carrega, não mostra número.
6. Só para quem vê o financeiro da obra.

## Decisões

- **Conta:** gasto dividido pela parte pronta (tarefas concluídas sobre o total). O total da obra soma os serviços, em vez
  de projetar a obra inteira de uma vez: um serviço caro e adiantado distorcia o número geral.
- **Sem ritmo não se inventa.** Serviço sem tarefa, sem despesa ou com menos de 10% pronto fica no previsto, ou no que já
  gastou quando passou dele.
- **Tarefas fora dos serviços:** se nenhum serviço tem ritmo, vale o da obra inteira, como era antes.
- **O nível é o do previsto.** A leitura desce enquanto a soma dos filhos bate com o pai; se o pai tem valor próprio
  diferente, vale ele, igual ao Orçado x realizado.
- **Despesa sem serviço** pode ser de algo já orçado: usa primeiro o saldo dos serviços sem ritmo, e só o que passar dele
  aumenta o total. Gasto em serviço sem previsto sempre aumenta. O cartão diz quanto há fora dos serviços previstos.
- **Limite conhecido:** material comprado antes de usar aumenta a projeção. O cartão avisa.

## Dados

Nada muda no banco. Usa `obra_frente`, `tarefas`, `obra_orcamento_etapa` e `obra_conta_lancamento`.

## Testes

`obras/lib/custoPorServico.test.ts`, `obras/components/CustoPorServico.test.tsx` e
`obras/components/ObraResumoExecutivo.test.tsx`.
