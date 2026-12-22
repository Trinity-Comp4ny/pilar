# SPEC: E-mail ao cliente na conferência do pagamento e lembrete de vencimento

**Data:** 2026-12-22  
**Status:** Em implementação  
**Autor:** Matheus (pedido) e Claude  
**Módulo:** portal, financeiro, agentes

## Problema

O cliente envia o comprovante pelo portal ([SPEC 203](./203-comprovante-pelo-portal-e-inicio-honesto.md)) e só descobre
a resposta se entrar de novo. E o lembrete de vencimento, que a Pilar já prepara
([SPEC 148](./148-pendencia-com-trabalho-pronto-cobranca-por-email.md)), só sai se alguém aprovar um por um.

## Objetivo

O cliente é avisado por e-mail quando o pagamento é confirmado ou recusado, e o escritório pode deixar o lembrete de
vencimento no automático.

**Fora de escopo:** cobrança automática de atraso, WhatsApp, recibo em PDF, escolher quantos dias antes.

## Requisitos

1. Confirmou ou recusou o comprovante: o cliente recebe um e-mail com a parcela e, na recusa, o motivo.
2. O e-mail espera 2 minutos, para o "Desfazer" da baixa valer antes. Confirmar de novo não repete o aviso.
3. Vale para qualquer baixa que encerre a conferência: lançamento, lista, lote ou conciliação.
4. Se o escritório recebeu só uma parte ([SPEC 204](./204-pagamento-parcial-e-conciliacao-de-varios.md)), o e-mail diz
   quanto entrou e quanto falta.
5. Recebem os acessos ativos do cliente no portal.
6. O serviço "Lembrar cliente do vencimento" fica em `/agentes`, aba Serviços. **Nasce desligado** e só administrador liga.
7. Ligado, envia às 09h um e-mail por parcela que vence em até 3 dias, com a chave Pix e o botão do portal (para quem
   tem acesso). Usa o rascunho da etapa 1 da cobrança: recusar o rascunho antes das 09h impede o envio.
8. Não sai lembrete de parcela vencida, paga, ou com comprovante em conferência.
9. Funciona com "Preparar cobranças" pausado. As etapas de atraso continuam com aprovação.
10. O envio automático aparece no Histórico como "Lembrete enviado".
11. Escritório sem e-mail cadastrado, suspenso ou em modo leitura não envia: a resposta do cliente não teria destino.

## Critérios de aceite

- [x] Dado o serviço desligado, então nenhum lembrete sai.
- [x] Dado o serviço ligado, então só sai a parcela que vai vencer, da própria empresa, uma vez.
- [x] Dado uma confirmação, então o cliente é avisado uma vez, mesmo se a baixa for desfeita e refeita.
- [x] Dado uma recusa depois da confirmação, então o cliente é avisado da recusa.
- [x] Caso de borda: e-mail bloqueado não conta como enviado, e uma falha não trava os outros.
- [ ] Verificação ao vivo em staging: receber os três e-mails.

## Dados e contratos

- Migration `20261282000000`: `pagamentos_informados.cliente_avisado_status`, `cobrancas.automatica`, serviço
  `lembrete_vencimento`, `conferencias_para_avisar()`, `lembretes_para_enviar()` e `cliente_avisos_disparar(p_modo)`.
- Edge function `cliente-avisos-cron` (`CRON_SECRET`): `conferencia` a cada 5 minutos, `lembrete` às 09h de Brasília.
- Testes: `supabase/tests/cliente_avisos.sql`, `cliente-avisos-cron/regras.test.ts` e `ServicosTab.test.tsx`.
