# Fatos primarios — fundacao da Nova Pilar

Estado: proposta de contrato V1, implementacao pura; sem gravacao ou telemetria nova. Referencia: card 06, [estrategia da Nova Pilar](../strategy/NOVA_DIRECAO_PILAR_2026-11.md) e [plano por modulo](../strategy/NOVA_PILAR_PLANO_POR_MODULO_2026-11.md).

## Limite da primeira onda

A Pilar ja tem um catalogo de eventos de produto (SPEC 098), para adocao e ativacao no PostHog. Fato primario de negocio tem outro proposito: registrar a fonte verificavel do que aconteceu, com autoria, contexto, versao, instante e evidencia. Nao enviar esse envelope ao PostHog. Nao alterar a politica de privacidade, o gate de telemetria nem os dados dos clientes nesta entrega.

O modulo `src/lib/impacto/eventosPrimarios.ts` define e valida um envelope tipado. Ainda nao e um ledger, banco, trilha de auditoria completa ou indicador de valor realizado.

## Candidatos a fontes e categorias

| Evento | Origem | Evidencia a conferir na futura integracao | Categoria |
| --- | --- | --- | --- |
| proposta_aceita | proposta | versao aceita e registro de aceite | operacional |
| disciplina_iniciada / disciplina_concluida | disciplina | transicao persistida e autoria | operacional |
| aditivo_recebido | aditivo | recebimento conciliado, nao mero aceite | receita adicional recebida |
| parcela_atrasada_recebida | parcela | vencimento anterior e recebimento | recebimento recuperado |
| medicao_pagamento_postergado | medicao | decisao validada e pagamento postergado | desembolso postergado |
| compra_economia_confirmada | cotacao | comparacao equivalente e compra comprovada | economia de compra |

Esses eventos sao candidatos a V1. Confirmar criterios de atribuicao, acesso e cobertura antes de ativar produtores. Recebimento atrasado nao e necessariamente receita incremental. Desembolso postergado nao e economia. Uma cotacao nao comprova compra economizada. Valor em centavos inteiros e metodologia versionada nao bastam para provar impacto.

## Contrato tecnico

- `empresaId` e `atorId` vem da identidade autenticada no servidor; nunca confiar no tenant informado pelo cliente. O ator nulo e reservado a eventos reais gerados pelo sistema.
- `ocorrenciaId` identifica o fato persistido na fonte (ex.: um pagamento especifico), nao uma tentativa ou um agregado inteiro. Uma entidade pode ter varias ocorrencias. A chave combina tenant, tipo, entidade e ocorrencia, com separadores estruturados. Nao muda ao repetir a mesma operacao.
- `origemVersao` identifica a versao da fonte quando existir. `schemaVersao` versiona o envelope e nao faz parte da chave idempotente.
- `ocorridoEm` e `registradoEm` sao instantes UTC distintos. A fonte e o servidor sao responsaveis por sua autenticidade.
- Evidencias sao referencias, nunca textos, contatos, comprovantes completos ou anexos no payload.
- Persistencia futura precisa garantir unicidade, transacao, RLS, verificacao de origem/evidencia e conflito explicito se a mesma chave chegar com conteudo material diferente. O construtor puro nao garante isso.
- Correcao, cancelamento e reversao precisam de eventos proprios, sem apagar historico. O contrato dessas transicoes e a atribuicao de impacto serao fechados antes da onda economica.
- North Star e agregacoes somente sobre beneficios verificados, nao sobre a contagem de envelopes validos.

## Proximos passos

Na onda 2 conectar produtores de aceite e ciclo de disciplinas a uma persistencia autorizada, depois de confirmar o desenho e a integracao. Na onda 3 ligar os fatos economicos, a Caixa e a confirmacao de impacto. Nenhuma migration, ativacao de feature ou nova coleta foi realizada nesta primeira fundacao.

## Verificacao

Testes unitarios do envelope: isolamento da chave, retry, ocorrencias distintas, categorias, dados faltantes, valores invalidos, instantes, deduplicacao e imutabilidade da entrada.
