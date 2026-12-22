# SPEC 207: escopo da proposta pelo briefing

**Status:** em implementação (22/12/2026). **Origem:** protótipo, quadro `v3-propostas`; primeira parte da [SPEC 173](./173-briefing-e-proposta-para-assinatura.md).

## Problema

O que o cliente pediu está nas anotações do lead, na conversa ou no e-mail. Montar o escopo é reler tudo e digitar disciplina por disciplina, e o que ficou sem resposta só aparece depois que a proposta saiu.

## O que faz

No passo "Fluxo e escopo" da proposta de projeto, **Escopo pelo briefing** abre um painel com as anotações do lead (ou vazio, para colar). A pessoa ajusta o texto e manda ler. Volta:

- cada disciplina ou serviço pedido, com a frase do briefing que o sustenta;
- local e área, se estiverem escritos;
- o que falta perguntar ao cliente.

A pessoa marca o que entra. Disciplina que existe no fluxo escolhido traz o prazo do escritório.

## Regras

1. A IA nunca devolve preço nem prazo: não há campo para isso na resposta.
2. Item sem frase literal do briefing é descartado no servidor. Área e local só voltam se estão no texto.
3. O que já está preenchido na proposta não muda: disciplina repetida não duplica, e só ganha entregáveis se estava sem.
4. Nada é gravado até a pessoa salvar a proposta. O texto do briefing não fica no registro de uso da IA.
5. Exige edição de Propostas, respeita o limite por minuto e gasta créditos. App externo não chama.
6. O briefing é dado: instrução escrita dentro dele é ignorada.

## Fora desta entrega

Guardar o briefing como registro próprio, formulário para o cliente preencher e assinatura (seguem na SPEC 173). Proposta de obra, que já tem a estimativa pela descrição (SPEC 138).
