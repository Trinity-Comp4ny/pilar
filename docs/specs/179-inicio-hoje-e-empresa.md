# SPEC 179: Início com Hoje e Empresa

Status: implementada (dezembro de 2026)

## Problema

O Início abria com o painel de gestão inteiro. Quem entra de manhã quer saber o que espera por ele, e
isso estava espalhado entre Agentes, Tarefas, Agenda e Obras.

## O que muda

- Duas abas no endereço (`/inicio` e `/inicio?aba=empresa`).
- **Hoje**: números do mês, Para responder (SPEC 177), Pede sua decisão, Obras em execução, Próximas
  entregas, Agenda de hoje e Feito pela Pilar.
- **Empresa**: o painel personalizável da SPEC 092, sem mudança de comportamento.
- Cabeçalho (SPEC 121) e a barra "Pergunte aos agentes" continuam nas duas abas.

## Regras

- Pede sua decisão junta aditivo preparado, ação pronta e pendência crítica ou alta. O que pode esperar
  fica só na fila de Agentes. Erro na busca nunca aparece como fila vazia.
- Os números vêm do `painel_gestao`, sem IA. Mês sem dado fica sem comparação. O recebido mostra o valor
  do mês passado, sem porcentagem, porque mês em curso contra mês fechado sempre parece queda.
- Módulo sem permissão não aparece, nem o número dele. O valor respeita "ocultar valores".
- Nada é enviado, aprovado ou pago a partir do Início: cada linha abre a tela onde a decisão acontece.

## Fora de escopo

Meta e projeção de resultado: a Pilar não tem base para afirmar isso.
