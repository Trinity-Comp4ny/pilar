# SPEC 211: Primeiro diagnóstico da planilha

**Data:** 2026-12-23
**Status:** Implementada
**Módulo:** Projetos, onboarding

Continua a [SPEC 202](./202-trazer-projetos-de-planilha-ou-proposta.md).

## Problema

Quem traz a planilha de projetos recebe uma lista igual à que já tinha. O ganho do primeiro dia não aparece.

## Requisitos

1. Depois de criar os projetos de uma **planilha**, a janela mostra "Seu escritório em números": projetos em andamento
   (com o valor dos contratos), com prazo vencido e entregues com atraso, com a média de dias.
2. Lista até 5 projetos com prazo vencido, do mais atrasado para o menos, e diz quantos ficaram de fora.
3. Só conta o que está na planilha e foi criado agora. Projeto sem prazo fica fora da conta e aparece como "sem prazo".
4. Sem nenhum prazo na planilha, a janela fecha como antes: não há o que mostrar.
5. Quem não vê valores financeiros não vê o valor dos contratos.
6. Se algum projeto falhou ou o plano encheu, a pessoa continua na conferência, sem diagnóstico.

## Decisões

- **Nada é estimado nem guardado.** O protótipo mostrava revisões além do contrato e parcelas em atraso; a planilha de
  projetos não traz isso, então não aparece. Com o uso, essas contas saem em Relatórios e no Financeiro.
- O atraso médio é só dos que atrasaram, a mesma conta do relatório de prazos
  ([SPEC 209](./209-relatorio-de-prazos-e-revisoes.md)).

## Testes

`diagnosticoDaImportacao.test.ts` e `ImportarProjetosDialog.test.tsx`.
