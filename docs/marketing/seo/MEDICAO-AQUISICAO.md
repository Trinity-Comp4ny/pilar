# Medição de aquisição da Pilar

O build da landing confere se todas as rotas pré-renderizadas estão no sitemap,
se as páginas usam o canonical esperado e se nenhuma delas contém noindex.
Depois do cutover, valide na Search Console em **Inspeção de URL** a home,
`/engenharia`, um artigo prioritário e `/planos`. Confira também o redirecionamento
de `/checkout?plano=pro` para o app com o parâmetro preservado.

## Funil no PostHog

| Etapa                | Evidência                                                       | Como interpretar                                                   |
| -------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------ |
| Descoberta           | Impressões e cliques por consulta/página na Search Console      | Comparar períodos equivalentes, separando marca e termos de compra |
| Interesse            | `landing_cta_clicked` com `cta`, `location`, `canal` e `pagina` | Cliques em demonstração medem intenção                             |
| Demonstração         | Reunião confirmada no CRM                                       | Registrar canal de atribuição quando disponível                    |
| Trial e cliente pago | Conta ativada e assinatura confirmada                           | Deduplicar por empresa e comparar os totais com o funil comercial  |

A referência da auditoria de 19/11/2026 é de 40 cliques e 566 impressões
entre 16/08 e 16/11. Usar essa janela como referência histórica. Conferir
se origem e eventos aparecem em um teste com consentimento aceito.

## Nomes dos eventos (conferido no código em 17/12/2026)

Não existe evento do PostHog chamado `agende_demo`. O nome é o valor da
propriedade `cta` do evento `landing_cta_clicked`. Para contar pedidos de
demonstração, filtrar `landing_cta_clicked` com `cta = agende_demo` (ou
`agendamento_iniciado` para quem abriu a agenda), por `location` e `pagina`.

| O que medir                      | Onde está hoje                                                      | Observação                                                                                                          |
| -------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Clique em "Agendar demonstração" | PostHog: `landing_cta_clicked`, `cta = agende_demo`                 | Só com consentimento de cookies                                                                                     |
| Origem do pedido de demonstração | Tabela `demo_interesses`, via a function `registrar-interesse-demo` | Não depende do consentimento (SPEC 149); é a base mais completa                                                     |
| Agenda aberta                    | PostHog: `landing_cta_clicked`, `cta = agendamento_iniciado`        | Abertura do calendário, não confirmação                                                                             |
| Agendamento confirmado           | PostHog: `landing_cta_clicked`, `cta = agendamento_confirmado`      | Calendly avisa o navegador (`calendly.event_scheduled`); só com consentimento e sem bloqueador, então conta a menos |
| GA4                              | **Não existe** tag no site                                          | Só Search Console e PostHog hoje                                                                                    |

## Pendências (dependem de decisão do dono)

- **`agendamento_confirmado` no servidor**: o evento atual vem do navegador e
  perde quem recusa cookies ou usa bloqueador. A contagem exata é o painel do
  próprio Calendly (reservas feitas); o webhook do Calendly é pago. Comparar os
  dois números dá a taxa de perda.
- **GA4**: conectar a propriedade à Search Console e decidir se a tag entra
  atrás do mesmo consentimento de cookies. Mudança de configuração externa,
  só com o "sim" do dono.
- **Eventos de conteúdo**: cliques nos CTAs dos artigos já passam por
  `trackCta` (`cta_artigo`); falta conferir no PostHog se aparecem, e criar o
  painel com filtro de ambiente (excluir preview e staging).
- Nenhum evento leva dado pessoal (nome, e-mail, telefone).
