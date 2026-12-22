-- SPEC 181: previsão de caixa das próximas semanas, para a Visão Geral do Financeiro.
-- SECURITY INVOKER: a RLS de contas, lançamentos e faturas decide o que entra na conta.
--
-- O que entra: o que já está lançado e em aberto, pela data de vencimento.
--  * Compra no cartão com fatura entra pela fatura (vencimento dela, só o que falta pagar), não de novo.
--  * A pagar vencido ainda vai sair: conta hoje.
--  * A receber vencido NÃO é contado: ninguém sabe quando entra. Volta à parte, para a tela dizer.
CREATE OR REPLACE FUNCTION public.caixa_previsto(p_semanas int DEFAULT 8)
RETURNS jsonb
LANGUAGE plpgsql STABLE
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_fim date;
  v_saldo numeric;
  v_contas int;
  v_out jsonb;
BEGIN
  IF p_semanas NOT BETWEEN 1 AND 26 THEN
    RAISE EXCEPTION 'semanas fora do intervalo: %', p_semanas;
  END IF;
  v_fim := v_hoje + p_semanas * 7 - 1;

  SELECT COALESCE(sum(saldo_atual), 0), count(*) INTO v_saldo, v_contas FROM public.view_financas_resumo;

  WITH abertos AS (
    SELECT l.tipo, l.valor, l.data_vencimento AS dia
    FROM public.lancamentos l
    WHERE l.deleted_at IS NULL AND l.tipo IN ('receita', 'despesa')
      AND l.status IN ('Pendente', 'Atrasado')
      AND NOT COALESCE(l.is_fatura_payment, false)
      AND l.fatura_id IS NULL
    UNION ALL
    SELECT 'despesa', f.valor_total - f.valor_pago, f.data_vencimento
    FROM public.faturas f
    WHERE f.deleted_at IS NULL AND f.status <> 'Paga' AND f.valor_total > f.valor_pago
  ),
  mov AS (
    SELECT CASE WHEN tipo = 'despesa' THEN GREATEST(dia, v_hoje) ELSE dia END AS dia,
      sum(valor) FILTER (WHERE tipo = 'receita') AS entra,
      sum(valor) FILTER (WHERE tipo = 'despesa') AS sai
    FROM abertos
    WHERE dia <= v_fim AND (tipo = 'despesa' OR dia >= v_hoje)
    GROUP BY 1
  ),
  dias AS (
    SELECT d.dia::date AS dia, (d.dia::date - v_hoje) / 7 AS semana,
      COALESCE(m.entra, 0) AS entra, COALESCE(m.sai, 0) AS sai,
      v_saldo + sum(COALESCE(m.entra, 0) - COALESCE(m.sai, 0)) OVER (ORDER BY d.dia) AS saldo
    FROM generate_series(v_hoje, v_fim, interval '1 day') d(dia)
    LEFT JOIN mov m ON m.dia = d.dia::date
  ),
  semanas AS (
    SELECT min(dia) AS inicio, max(dia) AS fim, sum(entra) AS entra, sum(sai) AS sai,
      (array_agg(saldo ORDER BY dia DESC))[1] AS saldo
    FROM dias GROUP BY semana
  )
  SELECT jsonb_build_object(
    'saldo_hoje', v_saldo,
    'contas', v_contas,
    'semanas', (SELECT jsonb_agg(to_jsonb(s) ORDER BY s.inicio) FROM semanas s),
    'menor', (SELECT jsonb_build_object('dia', d.dia, 'saldo', d.saldo) FROM dias d ORDER BY d.saldo, d.dia LIMIT 1),
    'receber_vencido', (
      SELECT jsonb_build_object('qtd', count(*), 'valor', COALESCE(sum(valor), 0))
      FROM abertos WHERE tipo = 'receita' AND dia < v_hoje),
    'pagar_vencido', (
      SELECT jsonb_build_object('qtd', count(*), 'valor', COALESCE(sum(valor), 0))
      FROM abertos WHERE tipo = 'despesa' AND dia < v_hoje)
  ) INTO v_out;
  RETURN v_out;
END;
$$;

REVOKE ALL ON FUNCTION public.caixa_previsto(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.caixa_previsto(int) TO authenticated;
