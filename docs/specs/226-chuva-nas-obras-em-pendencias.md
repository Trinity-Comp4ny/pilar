# SPEC 226: Chuva nas obras em Pendências

**Data:** 2026-12-31  
**Status:** Em revisão  
**Autor:** Matheus + Claude  
**Módulo:** obras, agentes

## Problema

O aviso de chuva usava um modelo de previsão só e errava muito: em seis meses de dados de oito capitais, 35% dos avisos
se confirmaram. Ele também só existia para quem abrisse Clima ou o cronograma da obra. E a cidade vinha sem o estado:
"Bom Jesus" do Rio Grande do Sul podia receber a previsão da homônima do Piauí.

## Objetivo

A Pilar confere a chuva de todas as obras em aberto uma vez por dia e avisa em Pendências quando a etapa marcada como
sensível está em risco, dizendo quantas previsões concordam.

**Fora de escopo:** sugerir data nova, marcar sozinha a etapa sensível, aprender com o clima do diário, vento e içamento
em Pendências (o aviso de vento continua nas telas).

## Requisitos

1. Chuva relevante é 5 mm ou mais no dia. Modelos comparados: ECMWF, GFS, ICON e GEM, pela Open-Meteo.
2. Um modelo: silêncio. Dois: "Pode chover, acompanhe". Três ou quatro: "Chuva provável, decida".
3. O aviso olha 7 dias, nas telas e em Pendências. Dia com menos de dois modelos disponíveis não conta.
4. Sem conseguir comparar as previsões, a tela diz isso; não conclui que está tudo bem.
5. A pendência é urgente quando a chuva é provável em até 3 dias. Fecha sozinha quando a previsão muda, a etapa é
   concluída ou a data sai da janela.
6. Dispensar "pode chover" não esconde o aviso de "chuva provável".
7. Previsão com mais de 36 horas, ou de uma coordenada que a obra não tem mais, não gera pendência.
8. Com o estado conhecido, a busca da cidade só devolve cidades daquele estado. Sem achar, a obra fica sem coordenada.

- **Segurança / RLS:** `obra_previsao_dia` só é lida e gravada pelo servidor (RLS ligada, sem policy nem grant).
- **Privacidade:** para a Open-Meteo vai só a coordenada, sem nome de obra, cliente ou empresa.

## Critérios de aceite

- [x] Os do banco: `supabase/tests/obras_chuva_pendencia.sql`.
- [x] A regra e a leitura dos modelos: `_shared/chuva.test.ts`, `clima-obras-cron/regras.test.ts`.
- [x] As telas: `clima/index.test.tsx`, `lib/clima.test.ts`, `lib/clima.fetch.test.ts`, `PendenciasTab.test.tsx`.

## Dados e contratos

- Tabela `obra_previsao_dia` (obra, dia, modelos que indicam chuva, total, volume, coordenada, hora).
- Edge `clima-obras-cron`, disparada por `clima_obras_disparar()` às 5h50 UTC, antes da fila (6h25 UTC).
- Tipos `clima_chuva_provavel` e `clima_chuva_possivel` em `agente_pendencias_detectar` (ADR 0065).

## Medição

Oito capitais, outubro de 2025 a março de 2026, 1.456 dias, previsão da véspera contra chuva medida por satélite.

| Regra                          | Avisos que se confirmam | Chuvas avisadas |
| ------------------------------ | ----------------------- | --------------- |
| Antiga, um modelo (aproximada) | 35%                     | 97%             |
| 2 ou mais modelos              | 62%                     | 76%             |
| 3 ou mais modelos              | 73%                     | 60%             |

## Decisões e riscos

- **Licença:** a API gratuita da Open-Meteo não permite uso comercial. Antes de produção, contratar o plano e gravar
  `OPEN_METEO_API_KEY` como secret da função. As consultas feitas pelo navegador seguem no endereço gratuito e precisam
  de solução própria.
- Obras já cadastradas mantêm a coordenada gravada: a correção do estado vale para cadastro e edição.
- O satélite mede área, não o canteiro: o acerto real pode variar em chuva de verão muito localizada.
