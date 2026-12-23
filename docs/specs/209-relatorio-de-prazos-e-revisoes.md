# SPEC 209: relatório de prazos e revisões

Status: implementada (PR #1366). Protótipo: Relatórios ("Prazo por disciplina") e diagnóstico da implantação.
Usa a linha de base da SPEC 162 e as revisões da SPEC 183.

## Problema

O escritório promete prazo de memória. Não vê quanto cada disciplina atrasa em média, nem quantas revisões
passaram do contrato sem virar aditivo.

## O que entra

- Novo tipo em Financeiro › Relatórios: **Prazos e revisões**, com o filtro de período que já existe.
- Quatro números: entregues no prazo, atraso médio, prazo real contra o combinado e revisões além do contrato,
  com quantas foram a pedido do cliente.
- Tabela por disciplina, por projeto ou por responsável. A linha do projeto abre o projeto.
- Exportar em CSV o que está na tela.

## Regras

- Conta a disciplina concluída no período. A data combinada é a linha de base; sem ela, a data prevista.
- O atraso médio é só das que atrasaram. O desvio soma os dias do início à conclusão, em dias corridos.
- A revisão entra pelo dia em que foi pedida. A posição dela no total da disciplina diz se passou do contrato.
- Sem limite informado, a revisão conta, mas não aparece como além do contrato. A tela diz quantas são.
- Disciplina com dois responsáveis aparece nas duas linhas e conta uma vez no total.
- Projeto de exemplo e projeto apagado ficam de fora.
- Sem migration, sem IA. O acesso é o do Financeiro, onde os relatórios moram.

## Fora do escopo

Valor em reais das revisões não cobradas, envio por e-mail e meta por pessoa.

## Testes

`prazos.test.ts`, `RelatorioPrazos.test.tsx`, `Relatorios.test.tsx`.
