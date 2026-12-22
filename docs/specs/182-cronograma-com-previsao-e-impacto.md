# SPEC: Cronograma do projeto com previsão e impacto

**Data:** 2026-12-22  
**Status:** Implementada  
**Autor:** Matheus (protótipo V3 e V5) e Claude  
**Módulo:** projetos

## Problema

Quando alguém da equipe informa uma nova data, o coordenador precisa descobrir à mão quais
disciplinas são empurradas e se a entrega ainda cabe no contrato. Aplicada a data, a combinada some.

## Objetivo

Ver o efeito de uma previsão antes de aceitar, aplicar tudo de uma vez e nunca perder a data combinada.

**Fora de escopo:** mudar o prazo do contrato, avisar o cliente, refazer a linha de base depois de um
aditivo, dependência escolhida disciplina a disciplina, carga da equipe (módulo Capacidade dormente).

## Requisitos

1. Gantt e Fluxo do projeto mostram prazo do contrato, entrega prevista e a folga (ou o atraso) em dias úteis.
2. Previsão informada e não aplicada aparece com quem informou, quando, e o botão "Ver impacto".
3. O impacto lista as disciplinas que ainda não começaram e são empurradas, e a nova entrega final.
   Usa o cálculo de `fluxoGrafo.ts`; quem já começou não é empurrado.
4. "Aplicar como previsão" grava a disciplina e as dependentes na mesma transação. Só quem edita o projeto.
5. Se passar do contrato, a tela avisa e leva a Escopo e aditivos. O prazo do projeto não é alterado.
6. Linha de base: acompanha a data enquanto o projeto está em Planejamento e congela depois. Só o banco
   escreve. No Gantt aparece sob a barra quando difere da previsão.
7. Lista e quadro de Projetos têm os recortes Todos, Pedem atenção e Meus, guardados na URL.

- **Segurança / RLS:** `disciplina_previsao_aplicar` confere empresa e edição e recusa app externo.
- **Multi-tenant:** dependente de outro projeto é recusada.

## Critérios de aceite

- [x] Dada uma previsão que empurra dependentes, quando aplico, então todas mudam juntas ou nenhuma muda.
- [x] Dada uma previsão que cabe na folga, então nenhuma outra disciplina muda.
- [x] Dada uma entrega depois do contrato, então a tela avisa e o prazo do projeto segue igual.
- [x] Dado um projeto em andamento, quando a data muda, então a combinada fica.

## Dados e contratos

- Migration `20261261000000_cronograma_previsao_e_linha_de_base.sql`; prova em `supabase/tests/cronograma_previsao.sql`.
- Nas disciplinas que já existem, a base nasce com a primeira data antes de uma previsão aplicada ou, sem isso, a atual.
