# SPEC 200: relatório semanal da obra

**Status:** implementada (22/12/2026). **Origem:** protótipo, quadro `f2-obra-relatorios`.

## Problema

O dono da obra pergunta toda semana como anda. O escritório já registrou a resposta no diário, mas
reescrevia no WhatsApp, sem saber depois o que mandou nem se foi lido.

## O que muda

- Em Relatórios da obra, "Relatório da semana" abre com o texto pronto: o que foi feito em cada dia
  do diário nos últimos sete dias, o que começa nos próximos sete e o avanço das tarefas.
- A pessoa ajusta ali mesmo e envia ao portal, ou guarda como rascunho (um por obra).
- "Enviados" mostra cada relatório com "Aberto em" ou "Ainda não aberto", e permite retirar.
- No portal, o mais recente aparece aberto na Visão geral da obra.
- A atualização de projeto (SPEC 184) também passa a dizer se o cliente abriu.

## Regras

- O texto é montado por regra, sem IA e sem gastar crédito. Ocorrências, pendências e valores não
  entram no rascunho.
- Nada é enviado sozinho. Enviado não muda: corrige-se retirando e enviando outro.
- Só envia obra que o cliente vê no portal (administração, visível e com cliente).
- "Aberto" é a primeira vez que o cliente abriu a página. A prévia do escritório (SPEC 199) não conta.
- Mesma tabela da SPEC 184 (`projeto_atualizacoes`), com `obra_id` no lugar de `projeto_id`.

## Fora

- Aviso por e-mail ou WhatsApp ao cliente e envio programado.
- Relatório mensal e fotos no texto (as fotos liberadas já aparecem no portal).

## Testes

pgTAP `supabase/tests/relatorio_semanal_obra.sql` (12); `relatorioSemanal.test.ts` e
`RelatorioSemanal.test.tsx`.
