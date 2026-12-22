# SPEC 190: cronograma geral

Status: implementada (PR #1335). Protótipo: Cronograma (V5) e Cronograma, visão Calendário.

## Problema

O cronograma de `/projetos/cronograma` só mostrava projetos. Quem projeta e executa precisava abrir obra por
obra para saber o que cai na mesma semana.

## O que entra

- Projetos e obras na mesma linha do tempo, em duas faixas. O recorte escolhe os dois, só projetos ou só obras.
- A obra abre nas fases. O clique leva ao cronograma dela, onde as datas mudam.
- Visão **Calendário** (`?visao=calendario`): prazo de projeto, de disciplina e fim de obra, no mês. No celular
  vira lista.
- Escala por semana, mês ou **trimestre**, nos três Gantts.
- Busca, cliente e pessoa do botão Filtros valem para as obras. Filtro que só existe em projeto (disciplina,
  prioridade, prazo, período, status) tira as obras da lista.
- Projeto paralisado passa a ter cor própria. Antes era o mesmo verde de concluído.

## Regras

- Período da obra: data real, senão a prevista, senão a das fases. Sem nenhuma, ela aparece no aviso "sem data".
- Obra concluída, entregue ou paralisada não conta como atrasada.
- Só vê obra quem tem o módulo Obras. Se a consulta das obras falhar, a tela avisa e mostra os projetos.
- Cliente e Responsável saíram da barra porque já estão no botão Filtros.

## Fora do escopo

- Arrastar a barra da obra aqui.
- **Carga da equipe**: depende do módulo Capacidade, dormente.
- **Novo marco**: não existe marco avulso no banco; os marcos de hoje são prazos de projeto, disciplina e obra.

## Testes

`obrasNoCronograma.test.ts`, `CronogramaProjetosTab.test.tsx` e `cronograma.test.ts`.
