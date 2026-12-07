# SPEC: Página de Fluxos e etapa editável no projeto

**Data:** 2026-12-07
**Status:** Fase 1 entregue; fase 2 em implementação (campo Etapa primeiro, aviso no projeto depois)
**Módulo:** projetos
**Estende:** SPEC 101 e SPEC 162

## Problema

A etapa de uma disciplina vem do fluxo aplicado e não pode ser ajustada no projeto. Os fluxos ficam num modal
dentro da tela de Projetos.

## Fases

1. **Página Fluxos** (`/projetos/fluxos`, sem migration): lista com etapas, prazo previsto e quantos projetos
   usam; editor em página inteira; duplicar e excluir.
2. **Etapa no projeto:** campo Etapa na disciplina; o projeto guarda a versão do fluxo recebida e as etapas
   ajustadas à mão; aviso no projeto quando o fluxo muda.
3. **Previsto x real** e sugestões a partir do histórico.

## Regras de atualização (fase 2)

- Nada muda sem alguém aceitar.
- Disciplina concluída e projeto concluído não mudam.
- Etapa ajustada à mão no projeto é mantida.
- Disciplina removida do fluxo continua no projeto; datas não são reescritas.

## Fora de escopo

Dependência escolhida disciplina a disciplina (fase 2 da SPEC 162), revisões, prazo de aprovação e parcelas no
fluxo, fluxos de obra.
