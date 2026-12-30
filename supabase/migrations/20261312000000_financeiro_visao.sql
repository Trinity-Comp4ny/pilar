-- Visão Geral do Financeiro: dados dos painéis de vencimento, projeto, cliente e conta.
-- SECURITY INVOKER: a RLS de contas, lançamentos e faturas decide o que entra na conta.
--
--  * projetos, clientes e vencido seguem o período e as mesmas regras dos indicadores
--    (get_finance_stats): fecham com "Receitas", "Despesas", "A receber" e "A pagar".
--  * vencimentos e contas são a posição de hoje, sem período. Compra no cartão entra pela
--    fatura, só com o que falta pagar, como em caixa_previsto.
CREATE OR REPLACE FUNCTION public.financeiro_visao(
  p_data_inicio date DEFAULT NULL,
  p_data_fim    date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql STABLE
SET search_path TO 'public', 'pg_temp'
AS $$
  WITH hoje AS (SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS d),
  base AS (
    SELECT l.tipo, l.valor, l.status, l.data_vencimento, l.fatura_id, l.projeto_id, l.projeto_nome,
      l.contraparte_id, l.contraparte_nome,
      public._finance_display_date(l.data_efetivacao, l.data_vencimento, l.status) AS dia
    FROM public.lancamentos l
    WHERE l.deleted_at IS NULL AND l.tipo IN ('receita', 'despesa')
      AND l.status <> 'Cancelado' AND NOT COALESCE(l.is_fatura_payment, false)
  ),
  periodo AS (
    SELECT * FROM base
    WHERE dia IS NOT NULL
      AND (p_data_inicio IS NULL OR dia >= p_data_inicio)
      AND (p_data_fim IS NULL OR dia <= p_data_fim)
  ),
  abertos AS (
    SELECT tipo, valor, data_vencimento AS dia FROM base
    WHERE status IN ('Pendente', 'Atrasado') AND fatura_id IS NULL
    UNION ALL
    SELECT 'despesa', f.valor_total - f.valor_pago, f.data_vencimento
    FROM public.faturas f
    WHERE f.deleted_at IS NULL AND f.status <> 'Paga' AND f.valor_total > f.valor_pago
  ),
  faixas AS (
    SELECT x.faixa, x.ordem,
      COALESCE(sum(a.valor) FILTER (WHERE a.tipo = 'receita'), 0) AS receber,
      COALESCE(sum(a.valor) FILTER (WHERE a.tipo = 'despesa'), 0) AS pagar
    FROM hoje h
    CROSS JOIN (VALUES
      ('vencido', 1, NULL::int, -1), ('ate_7', 2, 0, 7), ('ate_30', 3, 8, 30),
      ('ate_60', 4, 31, 60), ('depois', 5, 61, NULL::int)
    ) x(faixa, ordem, de, ate)
    LEFT JOIN abertos a
      ON (x.de IS NULL OR a.dia >= h.d + x.de) AND (x.ate IS NULL OR a.dia <= h.d + x.ate)
    GROUP BY x.faixa, x.ordem
  ),
  projetos AS (
    SELECT projeto_id AS id, COALESCE(max(projeto_nome), 'Projeto') AS nome,
      COALESCE(sum(valor) FILTER (WHERE tipo = 'receita'), 0) AS receitas,
      COALESCE(sum(valor) FILTER (WHERE tipo = 'despesa'), 0) AS despesas
    FROM periodo WHERE projeto_id IS NOT NULL GROUP BY projeto_id
  ),
  maiores AS (SELECT * FROM projetos ORDER BY receitas + despesas DESC, nome LIMIT 5),
  clientes AS (
    SELECT contraparte_id AS id, COALESCE(max(contraparte_nome), 'Sem cliente') AS nome, sum(valor) AS valor
    FROM periodo WHERE tipo = 'receita' GROUP BY contraparte_id
  )
  SELECT jsonb_build_object(
    'vencido', (
      SELECT jsonb_build_object(
        'receber', COALESCE(sum(valor) FILTER (WHERE tipo = 'receita'), 0),
        'pagar', COALESCE(sum(valor) FILTER (WHERE tipo = 'despesa'), 0))
      FROM periodo, hoje WHERE status IN ('Pendente', 'Atrasado') AND data_vencimento < hoje.d),
    'vencimentos', (
      SELECT jsonb_agg(jsonb_build_object('faixa', faixa, 'receber', receber, 'pagar', pagar) ORDER BY ordem)
      FROM faixas),
    'projetos', COALESCE((
      SELECT jsonb_agg(to_jsonb(m) ORDER BY m.receitas - m.despesas DESC, m.nome) FROM maiores m), '[]'::jsonb),
    'projetos_total', (SELECT count(*) FROM projetos),
    'clientes', COALESCE((
      SELECT jsonb_agg(to_jsonb(c) ORDER BY c.valor DESC, c.nome) FROM clientes c), '[]'::jsonb),
    'contas', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', v.conta_id, 'nome', v.conta_nome, 'saldo', v.saldo_atual)
        ORDER BY v.saldo_atual DESC, v.conta_nome)
      FROM public.view_financas_resumo v), '[]'::jsonb)
  );
$$;

REVOKE ALL ON FUNCTION public.financeiro_visao(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.financeiro_visao(date, date) TO authenticated;
