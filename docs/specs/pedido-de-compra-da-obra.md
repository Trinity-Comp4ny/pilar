# Pedido de compra da obra

O pedido registra a necessidade da obra, a autorização de compra e a entrega. Ele vincula a [cotação](018-cotacoes-na-obra.md), a conta da obra e o [estoque](019-estoque-da-obra.md).

## Onde entra

Na aba Cotações da obra, mostrar as solicitações e os pedidos vinculados. Permitir começar por uma necessidade sem fornecedor e vincular uma cotação já existente. A cotação continua exibindo as propostas comparáveis e o fornecedor escolhido. Para compra direta, registrar fornecedor, valor e justificativa na solicitação antes de encaminhar para aprovação.

A solicitação guarda obra, etapa opcional, solicitante, descrição, quantidade, unidade e data de necessidade. O pedido guarda a versão da proposta escolhida ou os termos da compra direta, a previsão de entrega e o responsável pelo recebimento. O histórico identifica o autor e a data de cada decisão.

## Estados e ações

| Estado | Ação que leva ao estado | Quem executa |
| --- | --- | --- |
| A pedir | Registrar necessidade ou editar uma solicitação devolvida | Equipe da obra com permissão |
| Aguardando aprovação | Encaminhar termos da compra para decisão | Comprador |
| Devolvido para ajuste | Devolver com motivo registrado | Aprovador |
| Aprovado para comprar | Autorizar a versão exibida da compra | Aprovador |
| A receber | Confirmar pedido com fornecedor, previsão e responsável pelo recebimento | Comprador |
| Recebido parcialmente | Registrar uma entrada inferior ao saldo pendente | Equipe da obra com permissão de recebimento |
| Recebido | Registrar a entrada do saldo restante | Equipe da obra com permissão de recebimento |
| Cancelado | Cancelar com motivo antes do primeiro recebimento | Escritório autorizado |

Alterar valor, fornecedor, item ou quantidade após o aceite exige nova aprovação antes de confirmar com o fornecedor. Depois de confirmado, preservar o histórico do pedido e do que já entrou. Uma entrega com divergência deve manter o saldo pendente e registrar a ocorrência. Cancelar saldo após recebimento parcial e tratar devolução ao fornecedor exigem movimentos de correção próprios.

## Aprovação e responsáveis

- A aprovação interna é feita por uma pessoa identificada com permissão na empresa. O fluxo inicial usa a central de notificações e abre o pedido correspondente.
- Para obras por administração, permitir o cliente como aprovador quando o gasto depende dele. A solicitação no portal apresenta somente os termos encaminhados, com a aprovação vinculada à versão exibida. O comprador acompanha a decisão pelo mesmo pedido.
- A pessoa indicada para receber e quem efetivamente conferiu são registrados separadamente. A autoria da conferência vem da sessão autenticada. O acesso deve respeitar a obra e a empresa.

## Estoque e financeiro

O pedido de 100 sacos pode ter duas entregas, de 60 e 40. A primeira gera uma entrada de 60 e deixa a entrega parcial. A segunda gera uma entrada de 40 e conclui o pedido. Uma baixa de 25 depois da primeira entrega deixa 35 em estoque e 40 ainda a receber.

Vincular cada conferência ao movimento de entrada existente em `obra_material_mov`. Conferência e entrada devem ser gravadas na mesma transação, com chave de idempotência para reenvio e controle de concorrência para impedir entrada acima do saldo. Validar material, unidade, obra, empresa e permissão no servidor. Para serviços, registrar aceite da execução sem movimentar estoque.

Usar o lançamento existente da conta da obra quando a aquisição virar despesa. A conferência, cada recebimento parcial e a baixa de consumo mantêm a referência ao pedido e ao lançamento, sem duplicar o valor financeiro.

## Entregas e aceite

1. **Pedido interno e aprovação do escritório.** Registrar necessidade, vincular cotação, encaminhar, devolver, aprovar e confirmar. Verificar isolamento entre empresas, bloqueio de transições inválidas e vínculo da notificação ao pedido. Cotações anteriores continuam acessíveis.
2. **Recebimento e estoque.** Validar compra de 100 com duas conferências de 60 e 40, reenvio da mesma conferência, entregas concorrentes e baixa independente. Conferir histórico de quem recebeu e saldo exibido sem duplicar despesa.
3. **Aprovação pelo cliente.** Confirmar acesso restrito ao portal da obra, aprovação da versão apresentada, retorno ao comprador e invalidação de aceites quando os termos mudarem.
