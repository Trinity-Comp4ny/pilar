# MCP fase 2 — primeira operação financeira (fundação)

Decisão de produto de 17/12/2026: MCP primeiro, serviços proativos depois, UI seguindo o artefato Pilar V4. O trabalho de um agente deve chegar à Caixa de entrada única, não criar outra central em Configurações.

O contrato `solicitacao-financeira.ts` é deliberadamente inacessível pelo transporte MCP nesta primeira PR de fundação. Não ativa escrita nem muda consentimento. O domínio recebe descrição, valor inteiro em centavos, vencimento, tipo (receita/despesa), projeto opcional e chave estável UUID. Sem baixa, pagamento, conta, cartão, anexos ou importação em lote. O identificador do escritório, usuário e cliente OAuth vêm do contexto verificado, nunca da entrada.

## Integração pendente antes de liberar

1. Homologar a SPEC 151 e resolver os riscos de Auth e de tokens revogados. Persistir grant específico para preparação financeira com opt-in explícito, revogação e rechecagem a cada chamada, mais permissão de ver e editar financeiro e assinatura ativa. Não permitir escrita genérica por token de app externo.
2. Validar a entrada na fronteira MCP também com Zod, anunciar a ferramenta apenas aos grants habilitados. O cliente RLS deve confirmar o projeto e o tenant. Implementar adapter restrito a agent_runs (tipo novo); conflito por índice de idempotência deve retornar o registro existente apenas do tenant/usuário, sem editar. Falhas não devolvem detalhes do banco.
3. Exibir rascunho na única caixa de entrada (reaproveitar `PendenciasTab.tsx`) com descrição, valor, vencimento, projeto, origem verificada e ações de revisão/rejeição. Não aparecer em outras empresas e não expor informações financeiras a quem perdeu acesso. Em Financeiro, link para a entidade após execução. A tela de Configurações deve gerenciar o grant; não duplicar a caixa de entrada.
4. Aprovação apenas via sessão Pilar humana autenticada, com nova verificação de tenant, permissão de edição, assinatura e dados atualizados. Transação com bloqueio do run e mudança atômica de estado para impedir execução dupla. Reutilizar regras de lançamentos existentes, sem chamar RPC genérica para tipo incompatível; registrar usuário/aprovação/data/resultado. Confirmar duplicidade de lançamento (a chave de requisição não significa conciliação financeira).
5. Testar casos de permissão negada, perda de permissão, outro tenant, retry, concorrência, erro e rejeição. Antes/depois real na PR visual, conforme Design System. Só então registrar tools/list/tools/call e homologar com contas fictícias.

Sem novo schema nesta fundação. A política atual de runs individuais é referência, não substitui as verificações de aprovação e visibilidade da fase 2.
