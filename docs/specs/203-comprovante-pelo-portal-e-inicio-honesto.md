# SPEC: Comprovante pelo portal do cliente e início que mostra o que está pendente

**Data:** 2026-12-22  
**Status:** Em implementação  
**Autor:** Matheus (pedido) e Claude  
**Módulo:** portal, financeiro

## Problema

O início do portal dizia "Nada pendente. Você está em dia." com uma parcela em atraso dentro do projeto. E quem já
pagou não tinha como avisar: mandava o comprovante por fora, e o escritório caçava a mensagem para dar a baixa.

## Objetivo

O cliente vê no início tudo que depende dele e informa o pagamento com o comprovante. O escritório confere e
confirma, ou recusa com o motivo, no próprio lançamento.

**Fora de escopo:** ler o comprovante com IA, pagamento dentro do portal, e-mail automático ao cliente depois da
conferência, e os aportes de obra.

## Requisitos

1. "Precisa de você" lista proposta sem aceite, comprovante recusado, parcela em atraso e parcela que vence em 7 dias.
2. "Você está em dia" só aparece com tudo carregado e nada pendente. Falha na leitura diz que falhou.
3. O início e a página do projeto leem a mesma função (`portal_financeiro`), para não discordarem.
4. Parcela em aberto tem "Já paguei": data, comprovante obrigatório (PDF ou imagem, até 10 MB) e observação.
5. Informar **não dá baixa**. A receita só vira Recebido quando o escritório confirma.
6. O escritório é avisado e vê o comprovante em "Pede sua ação", no lançamento e na aba Pagamentos do projeto.
7. Confirmar pede a data e, se a parcela não tem conta, a conta. Recusar exige motivo, que o cliente lê no portal.
8. Um comprovante por vez em conferência. Depois da recusa, o cliente pode enviar outro.
9. Enquanto há comprovante em conferência, a cobrança da parcela é bloqueada.
10. Qualquer baixa (lista, lote, conciliação) encerra a conferência. Desfazer a baixa devolve o comprovante para conferir.
11. A chave Pix do escritório aparece com "Copiar" enquanto houver parcela em aberto.

- **Segurança / RLS:** `pagamentos_informados` só é lida por quem vê o financeiro da empresa e só é gravada por função.
  O comprovante fica em bucket privado, aberto por link temporário. O cliente só informa parcela de projeto dele.

## Critérios de aceite

- [x] Dado uma parcela em atraso, quando o cliente abre o início, então ela aparece e "em dia" não.
- [x] Dado um comprovante enviado, então a parcela fica "Em conferência" e continua em aberto no financeiro.
- [x] Dado a confirmação, então a receita vira Recebido na data informada, com conta.
- [x] Dado a recusa, então o cliente vê o motivo e pode reenviar.
- [x] Caso de borda: outro cliente, outra empresa ou membro sem financeiro não informa, não vê e não decide.

## Dados e contratos

- Tabela `pagamentos_informados` e bucket `comprovantes-pagamento` (migration `20261279000000`).
- `portal_financeiro(p_token)`, `portal_registrar_pagamento_informado(...)` (só a edge function chama) e
  `rpc_decidir_pagamento_informado(p_id, p_confirmar, p_data, p_conta, p_motivo)`.
- Edge function `portal-informar-pagamento` (multipart, 20 envios por hora por IP).
- Testes: `supabase/tests/portal_pagamento_informado.sql`, `ClienteDashboard.test.tsx`,
  `InformarPagamentoDialog.test.tsx` e `PagamentoInformadoCard.test.tsx`.
