# SPEC 179: Início com Hoje e Empresa

Status: implementada (dezembro de 2026)

## Problema

O Início abria com o painel de gestão inteiro. Quem entra de manhã quer saber o que espera por ele, e
isso estava espalhado entre Agentes, Tarefas, Agenda e Obras.

## O que muda

- Duas visões no endereço (`/inicio` e `/inicio?aba=empresa`). No computador, com o menu aberto, elas
  moram no menu lateral do Início (Hoje, Empresa, Minha agenda, Feito pela Pilar, fixados e abertos há
  pouco); no celular e com o menu recolhido, ficam em abas.
- **Hoje** é o que a pessoa precisa fazer: barra dos agentes, Para responder (SPEC 177), Para resolver,
  Sua semana e uma linha do que a Pilar fez.
- **Empresa** é como o escritório vai: resumo semanal (SPEC 121), números do mês e o painel
  personalizável (SPEC 092). O layout padrão não repete a faixa do mês (saem os blocos de números) nem
  Hoje (saem vencendo e aguardando aprovação). Layout já salvo pela pessoa não muda.

## Regras

- Para resolver junta aditivo preparado, ação pronta, pendência crítica ou alta e obra sem diário há
  mais de três dias, com filtro por assunto e cinco linhas por vez. O que pode esperar fica só na fila
  de Agentes. Erro na busca nunca aparece como fila vazia.
- A linha inteira é o link; não há botão repetido por linha.
- Os números vêm do `painel_gestao`, sem IA. Mês sem dado fica sem comparação. O recebido mostra o valor
  do mês passado, sem porcentagem, porque mês em curso contra mês fechado sempre parece queda.
- Módulo sem permissão não aparece, nem o número dele. O valor respeita "ocultar valores".
- Nada é enviado, aprovado ou pago a partir do Início: cada linha abre a tela onde a decisão acontece.

## Fora de escopo

Meta e projeção de resultado: a Pilar não tem base para afirmar isso.
