# MCP fase 2 — primeira operação financeira

Decisão de produto de 17/12/2026: MCP primeiro, serviços proativos depois, UI seguindo o artefato Pilar V4. O trabalho de um agente deve chegar à Caixa de entrada única, não criar outra central em Configurações.

## Implementado, ainda sem exposição no transporte

- Contrato estrito: descrição, valor inteiro em centavos, vencimento, tipo (receita/despesa), projeto opcional e chave UUID estável. Sem baixa, pagamento, conta, cartão, anexos ou importação em lote. Identidade e tenant vêm do contexto verificado, nunca da entrada.
- Adapter de persistência em agent_runs: RPC exclusiva do service_role bloqueia grant, consentimento, sessão, perfil, empresa e projeto na transação; só inserção de rascunho pendente; conflito recupera registro por escritório, autor, tipo, chave e app; nunca sobrescreve. RLS restringe o tipo ao backend e sua leitura à sessão humana do autor com financeiro.
- Opt-in específico da Pilar (`seguranca.mcp_financeiro_grants` fica fora da Data API). As RPCs humanas permitem habilitar/revogar apenas o próprio app no próprio escritório. A consulta GET verifica sessão existente, consentimento OAuth vigente, opt-in, sigilo financeiro, empresa ativa e assinatura. Sessões novas exigem novo opt-in; reconexões não restauram a autorização anterior. Uso de metadados internos do Auth verificados no schema de staging; validar a compatibilidade no CI e no fluxo real.
- RPC de revisão humana: trava o run por autor/tenant, revalida permissões do app, dados e projeto, cria receita/despesa **Pendente** em transação única com auditoria obrigatória. Retry retorna o mesmo resultado. Rejeição não cria lançamento. Duplicidade exata (descrição, valor, data, projeto) é bloqueada, com serialização das aprovações MCP por escritório; não equivale a conciliação e não impede todos os conflitos com escrita manual concorrente.
- Fronteira Zod e descritor MCP dedicados. A função de execução consulta o grant sem cache e falha fechada, mas ainda não está registrada em tools/list/tools/call.

## Próximos gates antes de ativar escrita

1. Autorização atômica implementada: a RPC registra consentimento, sessão e versão do opt-in; revisão revalida os três. Verificar concorrência e staging real. Manter o bloqueio global de escrita por token externo.
2. Configurações > Integrações: listar apps OAuth (SDK na sessão humana), mostrar autorização específica, permitir habilitar, revogar e desconectar. Nenhum opt-in automático. A UI de consentimento OAuth padrão continua de leitura.
3. Caixa de entrada existente (`PendenciasTab.tsx`): descrição, valor, data, projeto, origem verificada, aprovar/rejeitar por RPC; link para o lançamento após execução. Sem caixa de entrada paralela. Antes/depois real no PR.
4. CI completo (Deno, migrations do zero, RLS/pgTAP, types-sync) e teste com duas sessões autenticadas em staging, incluindo perda de acesso, reautorização, concorrência, erro e rejeição. Só depois registrar a ferramenta para quem habilitou e homologar com dados fictícios.

As novas migrations não foram aplicadas em staging/produção. O arquivo de tipos foi atualizado conforme as assinaturas SQL; confirmar geração no banco local/CI. Nenhum usuário recebe acesso de escrita MCP por este PR.

### Ativação controlada (beta em staging)

O transporte só anuncia a ferramenta de preparação quando o projeto Supabase é
o de staging, `MCP_FINANCEIRO_WRITE_ENABLED=true`, a assinatura permite
escrita, o token OAuth traz sessão e cliente válidos e o consentimento
financeiro granular estiver ativo. A execução revalida a permissão e a RPC
privilegiada bloqueia/valida o grant e a sessão na mesma transação. Em outros
ambientes ou quando a flag não existe, as seis ferramentas de leitura ficam
inalteradas. Não setar a flag até deploy da interface de revisão e preparação de
uma conta fictícia para homologação. Desligá-la encerra novas solicitações.
