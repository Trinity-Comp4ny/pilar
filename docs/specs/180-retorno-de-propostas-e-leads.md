# SPEC 180: Retorno de propostas e leads parados

Status: implementada (dezembro de 2026)

## Problema

A proposta sai e ninguém lembra de voltar a falar com o cliente. O lead esfria do mesmo jeito.

## O que muda

- **Proposta enviada** ganha retorno sugerido em 3 e em 7 dias úteis. Aparece na lista, na proposta e, no
  dia, em "Pede sua decisão" e na fila de Agentes.
- **Retomar contato** abre com a mensagem escrita por modelo, sem IA. A pessoa edita, abre no WhatsApp ou no
  e-mail dela e registra que falou.
- **Registrar resposta** guarda o que o cliente disse e encerra a cadência.
- **Lead parado há 7 dias** mostra uma sugestão, com o último registro como motivo: usar, definir outro ou
  dispensar.

## Regras

- A data mora na view `propostas_retorno`. Lista, proposta e fila leem o mesmo número.
- Para de sugerir quando: o cliente respondeu, já houve dois contatos, a proposta foi aceita, recusada ou
  venceu. Versão nova enviada recomeça a conta.
- O próximo passo combinado no lead manda mais que a regra.
- Proposta enviada antes desta spec, sem versão registrada, não tem data de envio e fica sem sugestão.
- Dia útil é segunda a sexta. Feriado não entra na conta.
- Dispensar a sugestão do lead vale por 7 dias.

## Limites

A Pilar não envia a mensagem, não procura cliente e não conclui que "não houve resposta": o que chega por
WhatsApp ou telefone só existe aqui se alguém registrar. A tela diz isso.

## Fora de escopo

Escopo da proposta escrito a partir do briefing do lead.
