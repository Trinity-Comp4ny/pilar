# SPEC 187: atas de projeto

Status: implementada (PR #1335). Protótipo: Reuniões e atas (V4, P0). Depende da SPEC 186.

## Problema

A reunião de compatibilização gera pendências que ninguém cadastra. A ata fica num documento e o combinado
se perde.

## O que entra

- Em Coordenação, a visão **Atas**: colar o texto, com título e data, e analisar.
- A função `ata-analisar` separa pendências, decisões e perguntas. Cada uma guarda a frase da ata que a
  sustenta, copiada letra por letra. Sem frase, não há sugestão.
- Pendência traz disciplina, responsável, prazo, prioridade e, quando for o caso, o apontamento já aberto que
  parece tratar do mesmo problema.
- A coordenação decide uma por uma: vincular ao que já existe, revisar e criar, ou rejeitar. Decisões e
  perguntas ficam registradas, sem virar pendência.
- O apontamento criado guarda de qual ata veio e o trecho no histórico.
- Analisar de novo só refaz o que não foi decidido.
- Apagar a ata remove o texto e as sugestões. Os apontamentos criados continuam.

## Regras de segurança

- A função lê tudo com o token de quem pediu, então a RLS separa as empresas.
- O modelo aponta disciplina, pessoa e apontamento pelo número de uma lista. Número fora da lista vira
  "a definir". O banco confere outra vez se cada referência é do projeto e da empresa.
- O texto da ata é dado, nunca instrução. A IA não cria, não vincula e não envia nada.
- Falha não grava sugestão. O registro de uso da IA não guarda o texto da ata.
- Gasta créditos de IA do plano, com o mesmo limite das outras leituras.

## Dado pessoal

A ata cita pessoas e o texto vai ao provedor de IA (ver `docs/ROPA.md`, item 9). A coordenação pode apagar a
ata a qualquer momento.

## Fora do escopo

Áudio e transcrição, envio da ata por e-mail e leitura de PDF.

## Testes

`supabase/tests/projeto_atas.sql`, `supabase/functions/ata-analisar/ata.test.ts`, `useAtas.test.tsx`,
`AtasDoProjeto.test.tsx`. A qualidade da extração com o modelo real ainda não tem avaliação automática.
