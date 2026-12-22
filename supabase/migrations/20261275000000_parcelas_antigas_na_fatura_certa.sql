-- Compras parceladas gravadas antes da SPEC 199: todas as parcelas ficaram na fatura da compra.
-- A parcela 1 fica onde está; a parcela n vai para n - 1 faturas depois. Decisão do dono (2026-12-22): só mexe
-- em fatura não paga. Se a fatura de origem ou qualquer destino já recebeu pagamento, a compra inteira fica como
-- está. Situação, valor e datas das parcelas não mudam; os totais das faturas são refeitos pelo trigger
-- tr_recalc_fatura_total_upd. Rodar de novo não faz nada: as parcelas já estarão em faturas diferentes.
DO $$
DECLARE
  v_parcela record;
BEGIN
  FOR v_parcela IN
    WITH compra AS (
      SELECT d.grupo_parcela, min(d.fatura_id::text)::uuid AS fatura_id, min(d.parcela_numero) AS primeira
      FROM public.despesas d
      WHERE d.deleted_at IS NULL AND d.cartao_id IS NOT NULL AND d.grupo_parcela IS NOT NULL
        AND d.parcela_numero IS NOT NULL AND NOT COALESCE(d.is_fatura_payment, false)
      GROUP BY d.grupo_parcela
      HAVING count(*) > 1 AND count(d.fatura_id) = count(*)
        AND count(DISTINCT d.fatura_id) = 1 AND count(DISTINCT d.cartao_id) = 1
        AND count(DISTINCT d.data_competencia) = 1 AND count(DISTINCT d.parcela_numero) = count(*)
    ), destino AS (
      SELECT d.id, d.grupo_parcela, f.cartao_id, d.parcela_numero - c.primeira AS meses,
        make_date(f.ano_referencia, f.mes_referencia, 1) AS mes_origem, ca.dia_fechamento
      FROM compra c
      JOIN public.faturas f ON f.id = c.fatura_id AND f.deleted_at IS NULL
        AND f.status <> 'Paga' AND COALESCE(f.valor_pago, 0) = 0
      JOIN public.cartoes ca ON ca.id = f.cartao_id AND ca.deleted_at IS NULL AND ca.dia_fechamento IS NOT NULL
      JOIN public.despesas d ON d.grupo_parcela = c.grupo_parcela AND d.deleted_at IS NULL
        AND d.cartao_id = f.cartao_id AND d.parcela_numero > c.primeira
    )
    SELECT x.* FROM destino x
    WHERE NOT EXISTS (
      SELECT 1 FROM destino y
      JOIN public.faturas p ON p.cartao_id = y.cartao_id
        AND make_date(p.ano_referencia, p.mes_referencia, 1) = (y.mes_origem + make_interval(months => y.meses))::date
      WHERE y.grupo_parcela = x.grupo_parcela AND (p.status = 'Paga' OR COALESCE(p.valor_pago, 0) > 0)
    )
  LOOP
    -- A véspera do fechamento está sempre dentro do ciclo da fatura de origem.
    UPDATE public.despesas
    SET fatura_id = public.fatura_da_compra(
      v_parcela.cartao_id, public._dia_no_mes(v_parcela.mes_origem, v_parcela.dia_fechamento) - 1, v_parcela.meses)
    WHERE id = v_parcela.id;
  END LOOP;
END;
$$;
