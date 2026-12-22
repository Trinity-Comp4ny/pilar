# SPEC: Contrato e execução por disciplina

**Data:** 2026-12-22  
**Status:** Implementada  
**Autor:** Matheus (protótipo, Escopo e aditivos) e Claude  
**Módulo:** projetos

## Problema

O contrato inclui um número de revisões. Na terceira, ninguém sabe se já passou do limite nem quem
causou, e o trabalho extra sai de graça.

## Objetivo

Ver por disciplina o que o contrato incluía e o que foi feito, com a causa de cada revisão, e levar
um pedido do cliente para um aditivo sem redigitar.

**Fora de escopo:** ler o contrato em PDF, buscar e-mail do cliente, calcular o valor do aditivo, enviar
sem a pessoa.

## Requisitos

1. Escopo e aditivos abre com "Contrato e execução": revisões feitas e incluídas, prazo combinado e
   previsto (SPEC 182), última mudança e situação.
2. O limite de revisões é informado por disciplina. Sem ele, nada é chamado de extraescopo.
3. Cada revisão tem causa: pedido do cliente, erro ou ajuste interno, terceiro. Pode ser dada ao
   registrar ou depois. Quem classifica é a pessoa.
4. Revisão causada pelo cliente oferece "Preparar aditivo", com disciplina e motivo preenchidos.
   Só para quem vê o financeiro.
5. O aditivo mostra quatro marcos: rascunho, enviado ao cliente, aceite do cliente, no contrato. Cada um só
   acende com o próprio registro: aprovar sem aceite não acende o aceite.

- **Segurança / RLS:** `rpc_definir_causa_revisao` confere empresa e edição de projetos e recusa app externo.
- **Multi-tenant:** outra empresa não lê nem classifica.

## Critérios de aceite

- [x] Dada a segunda revisão com limite 1 e sem causa, então a situação é "Definir causa".
- [x] Dada a causa "Pedido do cliente" além do limite, então a situação é "Além do contrato".
- [x] Dada disciplina sem limite, então nunca aparece como além do contrato.
- [x] Dado aditivo aprovado sem aceite registrado, então o marco do aceite segue pendente.

## Dados e contratos

- Migration `20261262000000_revisoes_contratadas_e_causa.sql`; prova em `supabase/tests/rpc_revisoes_disciplina.sql`.
