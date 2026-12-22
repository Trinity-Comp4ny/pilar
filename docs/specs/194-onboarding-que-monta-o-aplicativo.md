# SPEC 194: Onboarding que monta o aplicativo

**Data:** 2026-12-22
**Status:** Em implementação (fase 1)
**Módulo:** cadastro, Início, menu

## Problema

O onboarding da SPEC 165 perguntava muito e mudava pouco: as respostas só ordenavam um checklist.
Dono de escritório de projeto entrava vendo Obras, com o mesmo Início de todo mundo e nenhum fluxo.

## Objetivo

Depois de criar a conta, a pessoa responde perguntas curtas e vê a Pilar dela se montando ao lado.
**Regra: cada pergunta muda algo visível no aplicativo. Se não muda, a pergunta sai.**

## Perguntas (fase 1)

| #   | Pergunta                | O que muda                                                                          |
| --- | ----------------------- | ----------------------------------------------------------------------------------- |
| 1   | Tipo de negócio         | Menu: só projeto oculta Obras; só obra oculta Projetos; os outros dois veem tudo    |
| 2   | O que entregam          | Primeiro fluxo de disciplinas (ou etapas, no sob medida). Só obra não vê a pergunta |
| 3   | Função                  | Blocos do Início da pessoa                                                          |
| 4   | O que mais pesa (até 3) | Blocos do Início (até dois de números fixos no topo); só dores dos módulos visíveis |
| 5   | Tamanho da equipe       | 6 pessoas ou mais: carga da equipe no Início                                        |
| 6   | Por onde começar        | O único próximo passo ao terminar (o pré-requisito vem antes)                       |
| 7   | Sua Pilar está pronta   | Liga e desliga módulos, com pelo menos um visível                                   |

"Blocos do Início" são os da aba **Empresa** ([SPEC 179](./179-inicio-hoje-e-empresa.md)). O Início continua abrindo em Hoje,
que já respeita os módulos ocultos.

## Requisitos

1. Tudo pode ser pulado. Sem resposta, nada é personalizado: vale o padrão do app.
2. A prévia e a gravação usam as mesmas funções puras (`src/lib/onboarding/personalizacao.ts`). A prévia nunca
   mostra número, porque a conta ainda não tem dado.
3. Só oferece começo que o app já faz hoje.
4. Bloco de dinheiro só entra se a pessoa escolheu uma dor de dinheiro ou é do financeiro (ADR 0038).
5. Falha em uma parte (menu, Início, fluxo, função) avisa e não impede a entrada.
6. O fluxo só é criado se a empresa ainda não tiver nenhum.
7. O dono responde função e tamanho da equipe aqui, e não mais nas telas de contato e escritório. O convidado
   continua respondendo a função no perfil, e o Início dele já abre com os blocos dela.
8. Módulo oculto para a empresa vale também para o admin ([ADR 0071](../architecture/adr/0071-modulo-oculto-da-empresa-vale-para-o-admin.md)).
9. Ao terminar, a pessoa vai direto ao começo que escolheu, e não ao Início.
10. Rascunho do questionário antigo recomeça da pergunta 1.

Sem migration: usa `set_modulos_ocultos`, `set_painel_layout`, `fluxos_disciplinas`, `profiles.funcao` e
`onboarding_respostas.contexto` (`versao = 2`).

## O que saiu

Aprofundamento por dor, projetos ativos, ferramentas em uso, texto livre e a tela de prévia da SPEC 165. O painel
"Dores do mercado" do Portal Ultra segue recebendo as dores; esses outros campos param de receber resposta nova.

## Medição

Evento `onboarding_personalizado` (tipo, função, porte, começo, módulos ocultos, falhas) e
`onboarding_pergunta_respondida` com `respondeu`, para achar a pergunta que mais se pula.

## Próximas fases

- **Fase 2:** fluxos prontos por tipo de negócio, projeto de exemplo, logo e foto. Ver [SPEC 198](./198-fluxos-prontos-e-projeto-de-exemplo.md),
  que acrescenta uma pergunta e passa o questionário para `versao = 3`.
- **Fase 3:** começar por uma planilha de projetos ou por uma proposta em PDF, como mais uma opção de "Por onde você
  quer começar?". Ver [SPEC 199](./199-trazer-projetos-de-planilha-ou-proposta.md).
