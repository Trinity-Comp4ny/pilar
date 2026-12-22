-- SPEC 205: a Pilar avisa o cliente por e-mail em dois momentos.
--
-- 1. Conferência: o escritório confirmou ou recusou o comprovante que o cliente enviou (SPEC 203).
--    Sai sempre, porque responde a algo que o cliente fez.
-- 2. Lembrete de vencimento: o rascunho da etapa 1 da cobrança (SPEC 148, 3 dias antes) sai sem
--    aprovação, só para a empresa que ligou o serviço. Nasce desligado. As etapas de atraso
--    continuam exigindo aprovação.
--
-- Quem envia é a edge function cliente-avisos-cron. O banco decide o que está pendente.

-- ---------------------------------------------------------------------------
-- 1. Marcas de envio
-- ---------------------------------------------------------------------------
ALTER TABLE public.pagamentos_informados
  ADD COLUMN cliente_avisado_status text CHECK (cliente_avisado_status IN ('confirmado', 'recusado'));
COMMENT ON COLUMN public.pagamentos_informados.cliente_avisado_status IS
  'Última decisão que o cliente recebeu por e-mail. Desfazer e confirmar de novo não repete o aviso.';

ALTER TABLE public.cobrancas ADD COLUMN automatica boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.cobrancas.automatica IS
  'true = lembrete que saiu sem aprovação, pelo serviço lembrete_vencimento.';

-- ---------------------------------------------------------------------------
-- 2. Serviço "lembrete_vencimento": desligado até um administrador ligar
-- ---------------------------------------------------------------------------
ALTER TABLE public.agente_servicos DROP CONSTRAINT agente_servicos_servico_check;
ALTER TABLE public.agente_servicos ADD CONSTRAINT agente_servicos_servico_check CHECK (servico IN
  ('acompanhamento', 'cobranca', 'guardiao_margem', 'monitorar_arquivos', 'confirmacao_tecnica', 'lembrete_vencimento'));

CREATE OR REPLACE FUNCTION public.agente_servico_ativo(p_empresa uuid, p_servico text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(
    (SELECT s.ativo FROM public.agente_servicos s WHERE s.empresa_id = p_empresa AND s.servico = p_servico),
    p_servico NOT IN ('confirmacao_tecnica', 'lembrete_vencimento'));
$$;

-- Troca pontual nas funções que já existem, com conferência do trecho (mesmo molde da SPEC 177).
CREATE FUNCTION pg_temp.sub_205(p_def text, p_de text, p_para text)
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  v_achou integer := (length(p_def) - length(replace(p_def, p_de, ''))) / length(p_de);
BEGIN
  IF v_achou <> 1 THEN
    RAISE EXCEPTION 'SPEC 205: esperava 1 ocorrência de [%], achei %', p_de, v_achou;
  END IF;
  RETURN replace(p_def, p_de, p_para);
END;
$$;

DO $troca$
DECLARE
  v_def text;
BEGIN
  -- O lembrete funciona mesmo com "Preparar cobranças" pausado: aí só a etapa 1 é preparada.
  v_def := pg_get_functiondef('public.cobranca_gerar_rascunhos(uuid)'::regprocedure);
  v_def := pg_temp.sub_205(v_def,
    $x$AND public.agente_servico_ativo(r.empresa_id, 'cobranca')$x$,
    $x$AND (public.agente_servico_ativo(r.empresa_id, 'cobranca')
        OR (r.data_vencimento >= current_date AND public.agente_servico_ativo(r.empresa_id, 'lembrete_vencimento')))$x$);
  EXECUTE v_def;

  v_def := pg_get_functiondef('public.agentes_servicos()'::regprocedure);
  v_def := pg_temp.sub_205(v_def,
    $x$('confirmacao_tecnica', 'confirmacao_tecnica_cron')$x$,
    $x$('confirmacao_tecnica', 'confirmacao_tecnica_cron'), ('lembrete_vencimento', 'lembrete_vencimento_cron')$x$);
  v_def := pg_temp.sub_205(v_def,
    $x$WHEN 'guardiao_margem' THEN CASE$x$,
    $x$WHEN 'lembrete_vencimento' THEN CASE WHEN public.agente_pendencia_visivel('financeiro') THEN
        (SELECT count(*)::integer FROM public.cobrancas c
          WHERE c.empresa_id = e.id AND c.status = 'rascunho' AND c.etapa = 1) ELSE 0 END
      WHEN 'guardiao_margem' THEN CASE$x$);
  EXECUTE v_def;

  v_def := pg_get_functiondef('public.agentes_historico(timestamptz, integer, text, boolean)'::regprocedure);
  v_def := pg_temp.sub_205(v_def,
    $x$c.decidida_em, 'cobranca', c.status, c.assunto,$x$,
    $x$c.decidida_em, CASE WHEN c.automatica THEN 'lembrete_vencimento' ELSE 'cobranca' END,
      CASE WHEN c.automatica THEN 'lembrete_enviado' ELSE c.status END, c.assunto,$x$);
  EXECUTE v_def;
END;
$troca$;

-- ---------------------------------------------------------------------------
-- 3. O que está pendente de envio (só a edge function lê)
-- ---------------------------------------------------------------------------
-- Uma linha por acesso ativo do cliente no portal. Espera 2 minutos para o "Desfazer" da baixa
-- valer antes do e-mail, e desiste depois de 24 horas, o prazo da chave que evita duplicar.
CREATE FUNCTION public.conferencias_para_avisar()
RETURNS TABLE (
  informe_id uuid, status text, motivo text, empresa_id uuid, empresa_nome text, empresa_email text,
  cliente_nome text, cliente_email text, projeto_id uuid, projeto_nome text,
  descricao text, valor numeric, falta numeric, pago_em date
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT i.id, i.status, i.motivo_recusa, e.id, e.nome, e.email, a.nome, a.email, p.id, p.nome,
         r.descricao, COALESCE(b.valor, r.valor),
         CASE WHEN b.id IS NOT NULL AND r.status IN ('Pendente', 'Atrasado') THEN r.valor END,
         COALESCE(b.data_recebimento, r.data_recebimento, i.data_pagamento)
  FROM public.pagamentos_informados i
  JOIN public.receitas r ON r.id = i.receita_id AND r.deleted_at IS NULL
  -- Recebimento parcial (SPEC 204): o que entrou está nele; a parcela fica só com o que falta.
  LEFT JOIN public.receitas b ON b.id = i.baixa_id AND b.deleted_at IS NULL
  JOIN public.projetos p ON p.id = r.projeto_id AND p.deleted_at IS NULL
  JOIN public.empresas e ON e.id = i.empresa_id AND e.deleted_at IS NULL AND e.leitura_desde IS NULL
  JOIN public.cliente_portal_accounts a
    ON a.cliente_id = i.cliente_id AND a.empresa_id = i.empresa_id AND a.ativo AND a.email IS NOT NULL
  WHERE i.status IN ('confirmado', 'recusado')
    AND i.cliente_avisado_status IS DISTINCT FROM i.status
    AND i.decidido_em BETWEEN now() - interval '24 hours' AND now() - interval '2 minutes'
    -- Sem o e-mail do escritório, a resposta do cliente não teria para onde ir.
    AND COALESCE(e.email, '') <> ''
    AND NOT public.empresa_assinatura_suspensa(e.id)
  ORDER BY i.decidido_em, i.id, a.email
  LIMIT 200;
$$;
REVOKE ALL ON FUNCTION public.conferencias_para_avisar() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.conferencias_para_avisar() TO service_role;

CREATE FUNCTION public.lembretes_para_enviar()
RETURNS TABLE (
  cobranca_id uuid, receita_id uuid, empresa_id uuid, empresa_nome text, empresa_email text,
  pix_chave text, pix_instrucoes text, cliente_nome text, cliente_email text, assunto text, abertura text,
  descricao text, valor numeric, data_vencimento date, projeto_portal_id uuid
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT c.id, r.id, e.id, e.nome, e.email, nullif(btrim(e.pix_chave), ''), nullif(btrim(e.pix_instrucoes), ''),
         cl.nome, c.destinatario_email, c.assunto, c.abertura, r.descricao, r.valor, r.data_vencimento,
         -- O botão do portal só vai para quem consegue entrar nele.
         (SELECT p.id FROM public.projetos p
           WHERE p.id = r.projeto_id AND p.deleted_at IS NULL
             AND EXISTS (SELECT 1 FROM public.cliente_portal_accounts a
               WHERE a.cliente_id = p.cliente_id AND a.empresa_id = p.empresa_id AND a.ativo))
  FROM public.cobrancas c
  JOIN public.receitas r ON r.id = c.receita_id AND r.deleted_at IS NULL AND r.status = 'Pendente'
  JOIN public.clientes cl ON cl.id = r.cliente_id
  JOIN public.empresas e ON e.id = c.empresa_id AND e.deleted_at IS NULL AND e.leitura_desde IS NULL
  WHERE c.status = 'rascunho' AND c.etapa = 1
    AND r.data_vencimento >= (now() AT TIME ZONE 'America/Sao_Paulo')::date
    AND public.agente_servico_ativo(c.empresa_id, 'lembrete_vencimento')
    AND COALESCE(e.email, '') <> ''
    AND NOT public.empresa_assinatura_suspensa(e.id)
    -- Quem já mandou o comprovante não recebe lembrete.
    AND NOT EXISTS (SELECT 1 FROM public.pagamentos_informados i WHERE i.receita_id = r.id AND i.status = 'em_analise')
  ORDER BY r.data_vencimento, c.id
  LIMIT 300;
$$;
REVOKE ALL ON FUNCTION public.lembretes_para_enviar() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lembretes_para_enviar() TO service_role;

-- ---------------------------------------------------------------------------
-- 4. Disparo por cron
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.cliente_avisos_disparar(p_modo text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
DECLARE
  v_url text;
  v_key text;
BEGIN
  -- A cada 5 minutos, quase sempre não há nada: nem chama a função.
  IF p_modo = 'conferencia' AND NOT EXISTS (SELECT 1 FROM public.conferencias_para_avisar()) THEN RETURN; END IF;

  v_url := public._cron_secret('app_supabase_url');
  v_key := public._cron_secret('app_cron_secret');
  IF COALESCE(v_url, '') = '' OR COALESCE(v_key, '') = '' THEN
    RAISE NOTICE 'cliente_avisos_disparar: vault secrets ausentes, disparo pulado';
    RETURN;
  END IF;

  PERFORM net.http_post(
    url     := v_url || '/functions/v1/cliente-avisos-cron',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body    := jsonb_build_object('modo', p_modo),
    timeout_milliseconds := 60000
  );
END;
$$;
REVOKE ALL ON FUNCTION public.cliente_avisos_disparar(text) FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('cliente-avisos-conferencia', '*/5 * * * *', $c$SELECT public.cliente_avisos_disparar('conferencia');$c$);
    -- 09h de Brasília: depois da varredura das 03h25, que prepara os rascunhos.
    PERFORM cron.schedule('cliente-avisos-lembrete', '0 12 * * *', $c$SELECT public.cliente_avisos_disparar('lembrete');$c$);
  END IF;
END;
$$;
