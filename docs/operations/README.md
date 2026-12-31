# Operações

Deploy, resposta a incidentes, runbooks e monitoramento. ← [voltar ao índice](../README.md)

| Documento                                                                          | O que é                                                                                                                        |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| [EMAILS.md](./EMAILS.md)                                                           | **Catálogo de e-mails**: todo disparo, quem recebe cada um, onde aparece valor em R$ e as regras de roteamento                 |
| [DEPLOY_CHECKLIST.md](./DEPLOY_CHECKLIST.md)                                       | Checklist de hardening de deploy (Supabase/Vercel/Cloudflare/Sentry)                                                           |
| [INCIDENT_RESPONSE.md](./INCIDENT_RESPONSE.md)                                     | **Fonte de verdade** para severidade, comunicação e resposta a incidentes                                                      |
| [BUG_ZERO_E_POLIMENTO.md](./BUG_ZERO_E_POLIMENTO.md)                               | Prazo de 7 dias para bug relatado e bloco semanal de polimento (SPEC 160)                                                      |
| [DISASTER_RECOVERY.md](./DISASTER_RECOVERY.md)                                     | Plano de recuperação de desastres (PITR, restore, RTO/RPO)                                                                     |
| [FINOPS.md](./FINOPS.md)                                                           | **Custo de infraestrutura**: plano e consumo por fornecedor, risco da Vercel, custo por empresa, revisão mensal                |
| [MARKDOWN_PARA_AGENTES.md](./MARKDOWN_PARA_AGENTES.md)                             | Markdown para agentes na landing: o que muda e como ligar                                                                      |
| [MCP_ENDERECO_PROPRIO.md](./MCP_ENDERECO_PROPRIO.md)                               | Endereço próprio do conector MCP em staging e produção: como funciona e como ligar                                             |
| [CUSTO_POR_EMPRESA.md](./CUSTO_POR_EMPRESA.md)                                     | Medição de consumo por empresa, hipóteses de orçamento e capacidade de atendimento                                             |
| [SUPPORT-TICKETS.md](./SUPPORT-TICKETS.md)                                         | Chamados de suporte com conversa nos dois sentidos: contrato, critérios e banco                                                |
| [load-testing.md](./load-testing.md)                                               | Estratégia de teste de carga, quando rodar, baseline                                                                           |
| [api-versioning.md](./api-versioning.md)                                           | Estratégia de versionamento de API das edge functions                                                                          |
| [STAGING_SETUP.md](./STAGING_SETUP.md)                                             | Setup do ambiente de staging (2º projeto Supabase)                                                                             |
| [PLANO_ENGENHARIA_2026-07.md](./PLANO_ENGENHARIA_2026-07.md)                       | Gap de CI/CD, secrets, migrations e ambientes contra o padrão dos repos AWS da Labrynth, com plano em 5 fases                  |
| [PLANO_ENGENHARIA_2026-10.md](./PLANO_ENGENHARIA_2026-10.md)                       | Análises externas conferidas contra o código: o que procede, o que não, e as ondas de gates de qualidade (E2E em PR, catracas) |
| [AUDITORIA_ATIVACAO_ASAAS_2026-09-01.md](./AUDITORIA_ATIVACAO_ASAAS_2026-09-01.md) | Duas integrações Asaas distintas (cliente vs plataforma); checklist pra ligar a cobrança de assinatura em sandbox              |
| [AUDITORIA_PRODUCAO_2026-10-14.md](./AUDITORIA_PRODUCAO_2026-10-14.md)             | Segunda leitura da produção: o que a primeira auditoria não viu, o que foi corrigido e o que depende do dono                   |
| [ESTIMATIVA_IMPORTAR_PRECOS_MENSAL.md](./ESTIMATIVA_IMPORTAR_PRECOS_MENSAL.md)     | Importar o CUB e o SINAPI todo mês (quem, onde, o que o leitor recusa)                                                         |

## Subpastas

- [`runbooks/`](./runbooks/) — procedimentos passo-a-passo de incidente (DB down, edge function falhando, Asaas down, etc.). Índice em [`runbooks/README.md`](./runbooks/README.md).
- [`monitoring/`](./monitoring/): SLOs, checks sintéticos de produção (workflow monitor-producao.yml) e status page.
- [`ai-evals.md`](./ai-evals.md): evals do ai-chat contra o modelo real (como rodar, limites, como adicionar caso).
