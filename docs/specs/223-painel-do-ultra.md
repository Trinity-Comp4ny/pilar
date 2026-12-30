# SPEC 223: Painel do Ultra

**Data:** 2026-12-30
**Status:** Implementada
**Módulo:** Ultra admin (página inicial, `/ultra-admin`)

## Problema

A "Visão geral" conta empresas, usuários e cadastros, mas não responde o que o dono da Pilar precisa saber no dia:
quanto entra por mês, quem está para sair e como andam as vendas. Esses números existiam, espalhados na área Time e na
Prospecção.

## Requisitos

1. A página inicial do Ultra vira "Painel" e mostra receita, clientes em risco de sair e vendas, em 30 ou 90 dias.
2. Cliente em risco aparece com o motivo em uma frase, quanto paga por mês e o WhatsApp com a mensagem pronta. Quem
   envia é a pessoa. Sem telefone no cadastro, a linha leva para a empresa.
3. Teste que termina em 48 horas aparece com o que a empresa já fez.
4. Mês sem registro de receita aparece com traço e a explicação, nunca como zero.
5. Só o ultra admin com segundo fator vê, na rota e no banco.

## Decisões

- **Em atraso continua cliente até cancelar** (decisão do dono, 2026-12-30). Antes o boleto vencido tirava a empresa da
  receita. Vale para o painel, a área Time e o resumo do agente Receita, que leem a mesma função.
- **Em risco** é quem paga e tem nota de saúde abaixo de 40 ou pagamento em atraso. Teste e convidada ficam fora.
- **Entrou e saiu** usam a mensalidade do plano. Compra direta, sem teste, passa a contar como novo pagante.
- **Prospecção por empresa, não por mensagem:** cada uma conta uma vez, na data da primeira mensagem. O lembrete não
  infla o número.
- **Contas do site** não incluem as que o ultra admin abriu à mão.
- "De onde vêm os pedidos de demonstração" foi para Prospecção, aba Resultados. Situação das empresas e cadastros
  recentes continuam em Empresas; atividade, em Atividade.

## Limites

- A receita usa o preço do plano. Desconto dado a um cliente não aparece.
- O histórico vem do retrato que o agente Receita grava quando roda. Retrato anterior a esta spec não contava quem
  estava em atraso.
- Lead de prospecção e empresa cadastrada não têm ligação: o funil da prospecção para na reunião.

## Dados

`ops_receita(p_dias)` ganha `entrou_valor`, `saiu`, `saiu_valor`, `mensalidades`, `historico`, `prospeccao` e `site`.
Sem tabela nova. Migration `20261308000000_painel_do_ultra.sql`.

## Testes

`supabase/tests/time_de_agentes.sql` (seção 8) e `src/pages/ultra-admin/Painel.test.tsx`.
