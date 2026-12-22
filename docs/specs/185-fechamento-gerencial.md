# SPEC: Fechamento gerencial do mês

**Data:** 2026-12-22  
**Status:** Implementada  
**Autor:** Matheus (protótipo, Financeiro › Relatórios) e Claude  
**Módulo:** financeiro

## Problema

O sócio monta o número do mês sem saber se ele está completo: falta extrato de uma conta, há
parcela vencida sem baixa, e o relatório sai como se estivesse tudo certo.

## Objetivo

Um relatório do mês que diz o que cobre, o que falta, e fica guardado como foi apresentado.

**Fora de escopo:** fechamento contábil, travar lançamentos do mês, comentário escrito por IA, gerar sozinho
todo mês, folha em linha separada (hoje é uma despesa como as outras).

## Requisitos

1. Para o mês escolhido (padrão: o anterior), mostra resultado por competência contra o mês anterior, caixa,
   e o extrato de cada conta: completo, parcial (com o período que falta) ou ausente.
2. Competência é a data de competência; sem ela, o vencimento. Compra no cartão conta na competência; no
   caixa conta o pagamento da fatura.
3. Trecho sem extrato só vira falta com mais de 5 dias seguidos: o arquivo diz a primeira e a última
   movimentação, não o período pedido ao banco.
4. São ressalvas: mês em andamento, conta sem extrato, movimentação a conferir, vencido sem baixa, baixa sem
   conta, lançamento sem categoria. Aparecem iguais na tela e no documento.
5. Gerar cria uma versão que não muda, com comentário opcional, autoria e data. Exporta em PDF e Excel.
6. O documento diz que é gerencial, não contábil.

- **Segurança / RLS:** quem gera informa só mês e comentário; números, versão e autoria são do banco. Sem função
  com privilégio elevado. App externo não gera.
- **Multi-tenant:** a RLS do financeiro decide o que entra.

## Critérios de aceite

- [x] Dada conta sem extrato no mês, então o documento sai com a ressalva.
- [x] Dada versão gerada, quando um lançamento muda, então a versão guarda os números de antes.
- [x] Dada outra empresa, então não lê nem soma.

## Dados e contratos

- Migration `20261264000000_fechamento_gerencial.sql`; prova em `supabase/tests/fechamento_gerencial.sql`.
