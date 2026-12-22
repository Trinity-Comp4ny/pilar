# SPEC: Serviços dos agentes e confirmação técnica

**Data:** 2026-12-22  
**Status:** Em implementação  
**Autor:** Matheus (protótipo V3) e Claude  
**Módulo:** agentes, projetos, tarefas

## Problema

O coordenador de um escritório multidisciplinar descobre tarde que uma disciplina parou: o status
só muda quando alguém lembra de editar. A Pilar já acompanha prazos, pastas, cobranças e margem
sozinha, mas ninguém via o que ela faz, quando rodou, se falhou, nem tinha como pausar.

## Objetivo

Ver e pausar cada serviço num lugar só, e saber de cada disciplina aberta o que a fonte mostrou e
quem confirmou a situação por último, sem reunião para perguntar.

**Fora de escopo:** concluir disciplina a partir de arquivo, mudar prazo de contrato, falar com
cliente ou fornecedor, medir horas poupadas, editar o prompt ou o limite de um serviço.

## Requisitos

1. `/agentes` tem quatro abas com endereço próprio (`?aba=`): Pergunte à Pilar, Serviços,
   Pendências e Histórico.
2. Serviços mostra os cinco serviços, a fonte, quando rodam, a última execução, o que há preparado,
   a autonomia e a situação. Só administrador liga ou pausa.
3. Serviço pausado não prepara nada novo. O que já estava preparado continua disponível.
4. O serviço de confirmação técnica nasce **desligado**, porque avisa pessoas da equipe.
5. Ligado, roda em dia útil às 08h e pede no máximo uma confirmação por pessoa por dia, na ordem:
   arquivo novo, prazo perto ou vencido, mais de 10 dias sem notícia.
6. Quem recebe o pedido responde em Tarefas, num toque: Em andamento, Em revisão, Concluída,
   Bloqueada (exige o motivo) ou Não sei dizer.
7. A previsão informada não muda o prazo. Quem edita o projeto pode aplicá-la à disciplina.
8. Disciplinas mostra evidência e última confirmação, agrupa por responsável, projeto, prazo ou
   disciplina, e filtra por atrasadas, com arquivo novo e sem confirmação.
9. Histórico mostra o que foi feito, a evidência, quem decidiu e as falhas, dentro do que cada
   pessoa pode ver.

- **Segurança / RLS:** `agente_servicos` e `disciplina_confirmacoes` com `empresa_id` e RLS. As RPCs
  conferem empresa e permissão, e recusam app externo.
- **Multi-tenant:** isolamento por `empresa_id` em toda leitura e escrita.

## Critérios de aceite

- [x] Dado um serviço pausado, quando o cron roda, então nada novo é preparado para a empresa.
- [x] Dado quem não é administrador, quando tenta pausar, então o banco recusa.
- [x] Dado arquivo novo sem resposta, então a disciplina aparece em "Com arquivo novo" e o status não muda.
- [x] Dada uma resposta "Bloqueada" sem motivo, então o registro é recusado.
- [x] Dada uma disciplina com checklist aberto, quando alguém responde "Concluída", então é recusado.
- [x] Dada outra empresa, então pedidos, evidências e histórico não aparecem.
- [x] Dada uma previsão informada, então a data só muda quando alguém com edição aplica.

## Dados e contratos

- Migration `20261258000000_servicos_dos_agentes_e_confirmacao_tecnica.sql`.
- RPCs: `agentes_servicos`, `agente_servico_definir`, `agentes_historico`, `disciplinas_evidencias`,
  `disciplina_confirmacao_pedir`, `disciplina_confirmar`, `disciplina_previsao_aplicar`.
- Prova: `supabase/tests/agentes_servicos_confirmacao.sql`.

## Plano de implementação

1. Banco, pausa por serviço e pgTAP.
2. Abas de `/agentes`.
3. Confirmação em Tarefas e em Disciplinas (todas e a do projeto).
4. Depois: evidência na lista de Projetos e a previsão no Cronograma.
