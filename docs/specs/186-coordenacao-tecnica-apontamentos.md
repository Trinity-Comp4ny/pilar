# SPEC 186: coordenação técnica com apontamentos

Status: implementada (PR #1335). Protótipo: Coordenação técnica (V4, P0).

## Problema

O conflito entre disciplinas (shaft que cruza viga, detalhe que falta, definição pendente) se perde em
conversa, e-mail e planilha. A Pilar tinha tarefas e disciplinas, mas nenhuma pendência técnica com dono,
prazo, disciplinas envolvidas e histórico.

## O que entra

- Seção **Coordenação** no projeto, em lista ou quadro, com recortes: abertos, críticos, vencidos, para
  validar e resolvidos. Filtros por disciplina, responsável e busca.
- Apontamento com código por projeto (AP-001), categoria, prioridade, local, evidência, responsável e prazo.
- Situações: aberto, em análise, em correção, aguardando validação, resolvido, reaberto, cancelado.
- Cada disciplina envolvida responde pela sua parte. Só com todas respondidas vai para validação.
- Só admin e coordenador validam, devolvem, reabrem e cancelam. Devolver, reabrir e cancelar pedem motivo.
- Histórico que só recebe linha: quem, o quê, quando e o comentário.
- Avisos na Pilar ao responsável (atribuído, devolvido, vencido) e à coordenação (para validar). O de prazo
  vencido só sai quando a coordenação clica em Avisar responsáveis, no máximo uma vez por dia e apontamento.

## Decisões

- **Todos da empresa veem todos os apontamentos do projeto.** O protótipo limitava o colaborador à própria
  disciplina. O modelo de acesso vigente dá projeto inteiro a todo membro; abrir exceção aqui seria uma
  segunda regra de acesso. O filtro por disciplina resolve o dia a dia.
- **O cliente não vê apontamento nem comentário.** Nada desta tela vai ao portal.
- **Toda escrita passa por função do banco**, que confere empresa, transição e papel. A tabela não aceita
  escrita direta.
- **Pedido do cliente não vira aditivo sozinho.** O painel sugere abrir Escopo e aditivos.
- A evidência é texto livre. O vínculo com uma versão de documento vem com a lista mestra.

## Fora do escopo

Marcação sobre prancha ou modelo, BCF, criação pelo portal e cobrança por e-mail.

## Testes

`supabase/tests/apontamentos_projeto.sql`, `apontamentos.test.ts`, `useApontamentos.test.tsx`,
`CoordenacaoTab.test.tsx`.
