# SPEC 202: Trazer projetos de uma planilha ou de uma proposta

**Data:** 2026-12-22
**Status:** Em implementação
**Módulo:** Projetos, cadastro

Fase 3 da [SPEC 194](./194-onboarding-que-monta-o-aplicativo.md).

## Problema

Escritório que chega já tem projetos andando. Digitar um por um é o que faz a pessoa adiar o começo.

## Requisitos

1. **Onde fica:** botão "Importar" em Projetos, "Trazer de um arquivo" no estado vazio e a opção "Trazer o que já tenho"
   em "Por onde você quer começar?", que leva a `/projetos?new=importar`. É uma opção, nunca o centro do onboarding.
2. **Planilha** (.xlsx, .xls, .csv; até 200 projetos): lida no navegador, sem IA e sem crédito. O cabeçalho pode estar
   abaixo de um título. Bastam a coluna do projeto e mais uma, e há um modelo para baixar.
3. **Proposta em PDF ou foto** (até 6 MB): lida pela edge function `proposta-ler`. Usa créditos e não guarda o arquivo.
   A IA só transcreve; datas, prazo e valores são conferidos em código.
4. **Nada é criado sem conferência.** Na planilha, a pessoa marca o que entra; na proposta, edita os campos. O que não
   deu para entender vira aviso, nunca um valor inventado.
5. Projeto com nome que já existe vem desmarcado.
6. **Cliente:** liga ao cadastro pelo nome e cria o que falta. Nome igual em dois cadastros, ou pessoa sem permissão de
   cadastrar cliente, deixa o projeto sem cliente e avisa.
7. **Disciplinas** que estão num fluxo do escritório entram com as tarefas dele. As datas só são calculadas quando o
   projeto começa hoje ou depois: senão ele nasceria atrasado.
8. Quem não vê valores financeiros não vê nem grava o valor.
9. **Limite do plano:** para no ponto em que encheu, diz o que fazer e mantém na lista só o que falta. Tentar de novo
   não duplica. Projeto que falha no meio é desfeito.
10. A dica guiada espera a janela aberta fechar (cobria os botões de quem chega do onboarding).

## Decisões

- "Pausado" entra como "Em andamento" com aviso: pausar exige motivo e data.
- Prazo em dias sem data de início conta a partir de hoje, e a pessoa vê a data antes de criar.
- A leitura de planilha é a mesma do cronograma da obra (`src/lib/planilha.ts`).

## Fora do escopo

- Parcelas, responsáveis e horas: ficam no próprio projeto.
- Escolher a aba do Excel: lê a primeira.

## A validar

A leitura de propostas reais pela IA, em staging.

## Testes

`planilha.test.ts`, `importarProjetos.test.ts`, `ImportarProjetosDialog.test.tsx`, `CompanySetup.test.tsx`,
`OnboardingTourController.test.tsx` e `supabase/functions/proposta-ler/esquema.test.ts`.
