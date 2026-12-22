# SPEC: Atualização ao cliente

**Data:** 2026-12-22  
**Status:** Implementada  
**Autor:** Matheus (protótipo, Projeto › Cliente) e Claude  
**Módulo:** projetos, portal do cliente

## Problema

O sócio monta à mão a mensagem de andamento: abre disciplina por disciplina, pergunta à equipe e
escreve. Por isso ela atrasa, ou sai com algo que ninguém confirmou.

## Objetivo

Abrir a aba Cliente do projeto com o texto pronto, revisar e publicar no portal.

**Fora de escopo:** publicar sozinha, avisar por e-mail ou WhatsApp, rotina semanal automática, reescrita por IA,
atualização de obra (a obra já tem o resumo da semana).

## Requisitos

1. O rascunho segue regra fixa, sem modelo de IA. Entra: disciplinas concluídas, a última resposta confirmada e a
   previsão informada nela.
2. Sem confirmação válida (SPEC 177), o texto diz "situação ainda não confirmada pela equipe".
   Disciplina não iniciada com início futuro aparece como "a iniciar".
3. Custo, horas, margem, responsável, observação interna e motivo de pausa nunca entram.
4. A pessoa edita, guarda rascunho (um por projeto) ou publica. Pode pedir a confirmação que falta sem sair do texto.
5. Publicada não é editada: retira-se do portal e publica-se outra. O escritório guarda quem publicou e quando.
6. O cliente vê a mais recente aberta e as anteriores a um toque. Não vê quem escreveu.

- **Segurança / RLS:** escrita só pelas funções, com `portal_cliente` em edição; app externo não escreve.
- **Multi-tenant:** o portal devolve só o publicado do projeto do próprio cliente.

## Critérios de aceite

- [x] Dado rascunho guardado, então o cliente não o vê.
- [x] Dada disciplina sem confirmação, então o texto declara isso em vez de supor.
- [x] Dada publicação retirada, então ela some do portal e fica no histórico do escritório.
- [x] Dado outro cliente ou outra empresa, então não lê nem publica.

## Dados e contratos

- Migration `20261263000000_projeto_atualizacoes_cliente.sql`; prova em `supabase/tests/projeto_atualizacoes_cliente.sql`.
