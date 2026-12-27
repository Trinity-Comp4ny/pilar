# SPEC: Agentes mais rápidos, baratos e úteis no dia a dia

**Data:** 2026-12-24
**Status:** Em implementação
**Autor:** Matheus (com apoio de agente de IA)
**Módulo:** agentes, conector MCP

Continua a [SPEC 213](./213-consulta-aberta-com-conferencia.md).

## Problema

As duas primeiras perguntas reais em staging levaram 6,6 e 9,4 segundos e gastaram de 16 a 18 mil tokens, contra média de
8 mil em produção antes da SPEC 213. O token sai do pacote do cliente. Cerca de 2 segundos eram gravações feitas antes de
mostrar a resposta. No conector, os links saíam sem o endereço do app. E o agente avisava o que falta no cadastro sem
oferecer um jeito de resolver ali.

## Objetivo

Responder mais rápido com menos tokens, sem afrouxar a conferência de números, e fazer cada resposta melhorar a próxima.

## Requisitos

Parte 1, sem mudança de tela:

1. A resposta aparece assim que passa na conferência; histórico, débito e log são gravados depois.
2. O planejador diz quando as consultas já bastam e a rodada seguinte é dispensada.
3. O catálogo vai por extenso só para a área da pergunta; o resto vai com os nomes.
4. O revisor entra quando pode achar erro que o código não acha: recusa, mais de uma consulta, lista, agrupamento ou
   período pedido sem filtro de data. A conferência de números, datas e links continua em todas.
5. Saldo das contas no catálogo.
6. Links completos no conector e perguntas prontas (`prompts/list`, `prompts/get`).
7. Frase da lacuna no singular e no plural.

Parte 2, com tela:

8. **Completar o cadastro pela conversa:** quando a resposta avisa que falta um dado, a pessoa preenche ali, confirma e pode
   refazer a pergunta.
9. **"Essa resposta ajudou?"** em cada resposta de consulta. A negativa vai para a fila de feedback do Ultra, com pergunta
   e resposta, só depois de a pessoa ver o texto e enviar.
10. **Perguntas sugeridas** no chat vazio, montadas com as pendências reais do escritório.

## Critérios de aceite

- [x] Uma consulta simples com período no filtro responde sem revisor; recusa e período sem filtro passam por ele.
- [x] Nenhuma fonte some do catálogo resumido.
- [x] Argumento de pergunta pronta só aceita mês e ano.
- [x] Tokens medidos com o modelo real: uma consulta simples gasta cerca de 5 mil (eram 16 a 18 mil em staging) e uma
      composta, 10 a 18 mil.
- [x] Resultado zero não encerra a busca: o planejador vê qual filtro zerou a conta (o eval pegou um zero falso).
- [x] Preencher grava só onde o campo continua vazio, só em campo da lista, e uma falha não impede as outras.
- [x] Tempo medido em staging (26/12): cerca de 11 s até a resposta aparecer, 6 s deles em idas ao banco feitas uma de cada
      vez. Leituras independentes passaram a rodar juntas e as gravações saíram do caminho da resposta.
- [x] Tempo medido de novo (27/12): 9,8 s. O banco caiu cerca de 3 s, mas uma consulta vazia e uma reescrita gastaram quase
      tudo. Argumentos fora do lugar passaram a ser aproveitados, e o redator é avisado quando há contas separadas.
- [ ] Tempo medido sem o retrabalho.
- [x] Conector testado de ponta a ponta num cliente de verdade (26/12), com os totais conferidos no banco.

## Decisões e riscos

- **Duas leituras não são parte uma da outra:** staging respondeu "37.488 m² iniciados, sendo 2.220 nos concluídos", mas um dos
  concluídos começou no ano anterior. O código reprova essa ligação quando as consultas têm filtros diferentes.
- **Preencher só o que está vazio:** a conversa completa, não corrige. Mudar valor existente continua nas telas.
- **Sem protótipo:** a SPEC 147 pedia protótipo antes das perguntas sugeridas. O dono pediu para fazer direto em 24/12.
- **Resposta negativa não vira teste sozinha:** o repositório é público e a pergunta pode ter dado de cliente. O caso entra
  em `ai-chat/evals` escrito à mão, com dado fictício.
- **Revisor sob demanda:** troca uma chamada por regra de código. O risco é erro de interpretação numa consulta simples; o
  retorno de "não ajudou" é o que mede isso.
- **Saldo:** é o que a Pilar calcula pelos lançamentos, não o extrato. Não há saldo de datas passadas.
