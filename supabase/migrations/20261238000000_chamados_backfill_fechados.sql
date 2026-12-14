-- A migration dos chamados criou status_atendimento com default 'novo' também para o
-- histórico: feedback já resolvido ou descartado apareceria em aberto no atendimento.
-- Só toca quem segue 'novo' e nunca teve conversa.
UPDATE public.feature_suggestions f
SET status_atendimento = CASE f.status_interno WHEN 'resolvido' THEN 'resolvido' ELSE 'encerrado' END
WHERE f.status_interno IN ('resolvido', 'descartado')
  AND f.status_atendimento = 'novo'
  AND NOT EXISTS (SELECT 1 FROM public.feature_suggestion_mensagens m WHERE m.chamado_id = f.id);
