-- Monitoramento externo de projetos: opt-in humano, baseline privado e lease.
-- Nenhum vínculo preexistente é habilitado. Apenas administradores do escritório
-- com acesso a Projetos podem consentir; Autodesk só usa a conexão do titular.
ALTER TABLE public.autodesk_conexoes
  ADD COLUMN monitoramento_geracao uuid NOT NULL DEFAULT gen_random_uuid();

CREATE TABLE seguranca.projeto_monitoramentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  projeto_id uuid NOT NULL REFERENCES public.projetos(id) ON DELETE CASCADE,
  drive_pasta_id uuid REFERENCES public.drive_pastas(id) ON DELETE CASCADE,
  autodesk_recurso_id uuid REFERENCES public.autodesk_recursos(id) ON DELETE CASCADE,
  titular_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  conexao_versao text NOT NULL,
  consentido_em timestamptz NOT NULL DEFAULT now(),
  revogado_em timestamptz,
  baseline jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(baseline) = 'array' AND jsonb_array_length(baseline) <= 1000),
  baseline_pronto boolean NOT NULL DEFAULT false,
  lease uuid,
  lease_ate timestamptz,
  proxima_execucao timestamptz NOT NULL DEFAULT now(),
  ultima_execucao timestamptz,
  ultima_ok timestamptz,
  ultimo_estado text CHECK (ultimo_estado IN ('ok','erro','incompleto','limite')),
  CHECK ((drive_pasta_id IS NULL) <> (autodesk_recurso_id IS NULL)),
  CHECK ((lease IS NULL) = (lease_ate IS NULL))
);
CREATE UNIQUE INDEX projeto_monitoramentos_drive ON seguranca.projeto_monitoramentos(drive_pasta_id) WHERE drive_pasta_id IS NOT NULL;
CREATE UNIQUE INDEX projeto_monitoramentos_autodesk ON seguranca.projeto_monitoramentos(autodesk_recurso_id) WHERE autodesk_recurso_id IS NOT NULL;
CREATE INDEX projeto_monitoramentos_empresa ON seguranca.projeto_monitoramentos(empresa_id);
CREATE INDEX projeto_monitoramentos_projeto ON seguranca.projeto_monitoramentos(projeto_id);
CREATE INDEX projeto_monitoramentos_titular ON seguranca.projeto_monitoramentos(titular_id);
CREATE INDEX projeto_monitoramentos_fila ON seguranca.projeto_monitoramentos(proxima_execucao) WHERE revogado_em IS NULL;
ALTER TABLE seguranca.projeto_monitoramentos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON seguranca.projeto_monitoramentos FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE seguranca.projeto_monitoramento_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  monitoramento_id uuid NOT NULL REFERENCES seguranca.projeto_monitoramentos(id) ON DELETE CASCADE,
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  observado_em timestamptz NOT NULL DEFAULT now(),
  novos integer NOT NULL CHECK (novos BETWEEN 0 AND 1000),
  alterados integer NOT NULL CHECK (alterados BETWEEN 0 AND 1000),
  CHECK (novos + alterados BETWEEN 1 AND 1000)
);
CREATE INDEX projeto_monitoramento_eventos_monitor ON seguranca.projeto_monitoramento_eventos(monitoramento_id, observado_em);
CREATE INDEX projeto_monitoramento_eventos_empresa ON seguranca.projeto_monitoramento_eventos(empresa_id);
ALTER TABLE seguranca.projeto_monitoramento_eventos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON seguranca.projeto_monitoramento_eventos FROM PUBLIC, anon, authenticated, service_role;

-- A mesma condição é checada antes de reivindicar e antes de gravar.
-- Em reconexão (inclusive mesma conta) é necessário novo consentimento.
CREATE FUNCTION seguranca.projeto_monitoramento_elegivel(p_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM seguranca.projeto_monitoramentos m
    JOIN public.projetos p ON p.id=m.projeto_id AND p.empresa_id=m.empresa_id AND p.deleted_at IS NULL
    JOIN public.empresas e ON e.id=m.empresa_id AND e.deleted_at IS NULL AND e.leitura_desde IS NULL
    JOIN public.profiles u ON u.id=m.titular_id AND u.empresa_id=m.empresa_id
      AND u.desativado_em IS NULL AND u.role IN ('owner','admin','ultra_admin')
    WHERE m.id=p_id AND m.revogado_em IS NULL
      AND p.status IN ('Planejamento','Execução','Em andamento','Revisão')
      AND NOT public.empresa_assinatura_suspensa(m.empresa_id)
      AND ('projetos'=ANY(public._universal_features()) OR e.features->'projetos'='true'::jsonb OR u.role='ultra_admin')
      AND (
        EXISTS (
          SELECT 1 FROM public.drive_pastas d
          JOIN public.google_drive_conexoes c ON c.empresa_id=d.empresa_id
          WHERE d.id=m.drive_pasta_id AND d.empresa_id=m.empresa_id AND d.projeto_id=m.projeto_id
            AND c.updated_at::text=m.conexao_versao
        ) OR EXISTS (
          SELECT 1 FROM public.autodesk_recursos r
          JOIN public.autodesk_conexoes c ON c.usuario_id=m.titular_id AND c.empresa_id=m.empresa_id
          WHERE r.id=m.autodesk_recurso_id AND r.projeto_id=m.projeto_id AND r.tipo='folders'
            AND c.monitoramento_geracao::text=m.conexao_versao
            AND (r.vinculado_ao_projeto OR EXISTS (SELECT 1 FROM public.autodesk_vinculos v WHERE v.recurso_id=r.id AND v.projeto_id=r.projeto_id))
        )
      )
  );
$$;
REVOKE ALL ON FUNCTION seguranca.projeto_monitoramento_elegivel(uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.projeto_monitoramento_configurar(p_fonte text, p_vinculo uuid, p_permitir boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_usuario uuid := auth.uid();
  v_projeto uuid;
  v_versao text;
  v_id uuid;
BEGIN
  IF v_empresa IS NULL OR v_usuario IS NULL OR p_vinculo IS NULL OR p_permitir IS NULL
     OR p_fonte NOT IN ('drive','autodesk') OR p_fonte IS NULL
     OR seguranca.eh_app_externo() OR NOT seguranca.mcp_sessao_ativa(NULL)
     OR NOT EXISTS (SELECT 1 FROM public.profiles u WHERE u.id=v_usuario AND u.empresa_id=v_empresa
       AND u.desativado_em IS NULL AND u.role IN ('owner','admin','ultra_admin'))
  THEN RAISE EXCEPTION 'Sessão da gestão necessária' USING ERRCODE='42501'; END IF;

  SELECT id INTO v_id FROM seguranca.projeto_monitoramentos
  WHERE empresa_id=v_empresa AND ((p_fonte='drive' AND drive_pasta_id=p_vinculo)
      OR (p_fonte='autodesk' AND autodesk_recurso_id=p_vinculo)) FOR UPDATE;
  IF NOT p_permitir THEN
    IF v_id IS NOT NULL THEN
      UPDATE seguranca.projeto_monitoramentos SET revogado_em=now(), baseline='[]',
        baseline_pronto=false, lease=NULL, lease_ate=NULL WHERE id=v_id;
    END IF;
    RETURN false;
  END IF;

  IF NOT public.user_has_feature('projetos','editor') OR public.empresa_assinatura_suspensa(v_empresa)
     OR NOT EXISTS (SELECT 1 FROM public.empresas WHERE id=v_empresa AND deleted_at IS NULL AND leitura_desde IS NULL)
  THEN RAISE EXCEPTION 'Sem acesso a projetos' USING ERRCODE='42501'; END IF;
  IF p_fonte='drive' THEN
    SELECT d.projeto_id, c.updated_at::text INTO v_projeto,v_versao
      FROM public.drive_pastas d JOIN public.google_drive_conexoes c ON c.empresa_id=d.empresa_id
      JOIN public.projetos p ON p.id=d.projeto_id AND p.empresa_id=d.empresa_id AND p.deleted_at IS NULL
      WHERE d.id=p_vinculo AND d.empresa_id=v_empresa
        AND p.status IN ('Planejamento','Execução','Em andamento','Revisão');
  ELSE
    SELECT r.projeto_id,c.monitoramento_geracao::text INTO v_projeto,v_versao
      FROM public.autodesk_recursos r JOIN public.projetos p ON p.id=r.projeto_id
      JOIN public.autodesk_conexoes c ON c.usuario_id=v_usuario AND c.empresa_id=v_empresa
      WHERE r.id=p_vinculo AND p.empresa_id=v_empresa AND p.deleted_at IS NULL AND r.tipo='folders'
        AND p.status IN ('Planejamento','Execução','Em andamento','Revisão')
        AND (r.vinculado_ao_projeto OR EXISTS (SELECT 1 FROM public.autodesk_vinculos v WHERE v.recurso_id=r.id AND v.projeto_id=r.projeto_id));
  END IF;
  IF v_projeto IS NULL OR v_versao IS NULL THEN
    RAISE EXCEPTION 'Vínculo ou conexão indisponível' USING ERRCODE='42501';
  END IF;
  IF v_id IS NOT NULL AND seguranca.projeto_monitoramento_elegivel(v_id)
     AND EXISTS (SELECT 1 FROM seguranca.projeto_monitoramentos WHERE id=v_id AND titular_id=v_usuario AND conexao_versao=v_versao)
  THEN RETURN true; END IF;
  IF v_id IS NULL THEN
    INSERT INTO seguranca.projeto_monitoramentos(empresa_id,projeto_id,drive_pasta_id,autodesk_recurso_id,titular_id,conexao_versao)
      VALUES(v_empresa,v_projeto,CASE WHEN p_fonte='drive' THEN p_vinculo END,
        CASE WHEN p_fonte='autodesk' THEN p_vinculo END,v_usuario,v_versao);
  ELSE
    -- Reautorizar não reaproveita baseline de um titular/conexão antiga.
    UPDATE seguranca.projeto_monitoramentos SET projeto_id=v_projeto, titular_id=v_usuario,
      conexao_versao=v_versao, consentido_em=now(), revogado_em=NULL, baseline='[]',
      baseline_pronto=false, lease=NULL, lease_ate=NULL, proxima_execucao=now(),
      ultima_execucao=NULL, ultima_ok=NULL, ultimo_estado=NULL WHERE id=v_id;
  END IF;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.projeto_monitoramento_configurar(text,uuid,boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.projeto_monitoramento_configurar(text,uuid,boolean) TO authenticated;

-- Apenas metadados operacionais; nunca devolve os fingerprints ou credenciais.
CREATE FUNCTION public.projeto_monitoramento_status(p_fonte text, p_vinculo uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_result jsonb;
BEGIN
  IF v_empresa IS NULL OR auth.uid() IS NULL OR seguranca.eh_app_externo()
     OR NOT seguranca.mcp_sessao_ativa(NULL)
     OR NOT public.user_has_feature('projetos','viewer') THEN
    RAISE EXCEPTION 'Sem acesso' USING ERRCODE='42501';
  END IF;
  SELECT jsonb_build_object('ativo',seguranca.projeto_monitoramento_elegivel(m.id),
      'ultima_ok',m.ultima_ok,'ultimo_estado',m.ultimo_estado,'baseline_pronto',m.baseline_pronto)
    INTO v_result FROM seguranca.projeto_monitoramentos m
    WHERE m.empresa_id=v_empresa AND ((p_fonte='drive' AND m.drive_pasta_id=p_vinculo)
        OR (p_fonte='autodesk' AND m.autodesk_recurso_id=p_vinculo));
  RETURN COALESCE(v_result,'{"ativo":false}'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.projeto_monitoramento_status(text,uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.projeto_monitoramento_status(text,uuid) TO authenticated;

-- Worker recebe um lote curto e apenas os IDs de recursos já autorizados.
-- O lock por lease evita dois crons sobre o mesmo vínculo, inclusive retries.
CREATE FUNCTION public.projeto_monitoramento_reivindicar()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  WITH fila AS (
    SELECT id FROM seguranca.projeto_monitoramentos m
    WHERE m.revogado_em IS NULL AND m.proxima_execucao <= now()
      AND (m.lease_ate IS NULL OR m.lease_ate < now())
      AND seguranca.projeto_monitoramento_elegivel(m.id)
    ORDER BY m.proxima_execucao, m.id LIMIT 4 FOR UPDATE SKIP LOCKED
  ), lote AS (
    UPDATE seguranca.projeto_monitoramentos m SET lease=gen_random_uuid(), lease_ate=now()+interval '5 minutes'
    FROM fila f WHERE m.id=f.id RETURNING m.*
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id',m.id,'lease',m.lease,'empresa_id',m.empresa_id,
      'projeto_id',m.projeto_id,'titular_id',m.titular_id,'conexao_versao',m.conexao_versao,
      'fonte',CASE WHEN m.drive_pasta_id IS NOT NULL THEN 'drive' ELSE 'autodesk' END,
      'pasta_id',d.pasta_id,'projeto_externo',r.projeto_externo,'recurso_externo',r.recurso_externo)), '[]'::jsonb)
  FROM lote m LEFT JOIN public.drive_pastas d ON d.id=m.drive_pasta_id
    LEFT JOIN public.autodesk_recursos r ON r.id=m.autodesk_recurso_id;
$$;
REVOKE ALL ON FUNCTION public.projeto_monitoramento_reivindicar() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.projeto_monitoramento_reivindicar() TO service_role;

-- Persistir só hashes SHA-256 dos IDs e metadados; sem nomes/URLs/conteúdo.
-- O banco calcula as mudanças e grava evento junto com o baseline.
CREATE FUNCTION public.projeto_monitoramento_registrar(p_id uuid,p_lease uuid,p_estado text,p_snapshot jsonb DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_m seguranca.projeto_monitoramentos%ROWTYPE;
  v_novos integer;
  v_alterados integer;
  v_baseline jsonb;
BEGIN
  SELECT * INTO v_m FROM seguranca.projeto_monitoramentos WHERE id=p_id FOR UPDATE;
  IF NOT FOUND OR p_lease IS NULL OR v_m.lease IS DISTINCT FROM p_lease
     OR v_m.lease_ate <= now() OR NOT seguranca.projeto_monitoramento_elegivel(p_id)
  THEN RETURN false; END IF;
  IF p_estado IS NULL OR p_estado NOT IN ('ok','erro','incompleto','limite') THEN
    RAISE EXCEPTION 'Estado inválido' USING ERRCODE='22023';
  END IF;
  IF p_estado='ok' THEN
    IF p_snapshot IS NULL OR jsonb_typeof(p_snapshot) <> 'array' OR jsonb_array_length(p_snapshot)>1000
    THEN RAISE EXCEPTION 'Snapshot inválido' USING ERRCODE='22023'; END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_snapshot) a
      WHERE jsonb_typeof(a)<>'object' OR NOT (a ? 'id' AND a ? 'fingerprint')
      OR (a - 'id' - 'fingerprint') <> '{}'::jsonb
      OR COALESCE(a->>'id','') !~ '^[0-9a-f]{64}$'
      OR COALESCE(a->>'fingerprint','') !~ '^[0-9a-f]{64}$')
      OR (SELECT count(DISTINCT a->>'id') FROM jsonb_array_elements(p_snapshot) a) <> jsonb_array_length(p_snapshot)
    THEN RAISE EXCEPTION 'Snapshot inválido' USING ERRCODE='22023'; END IF;
    SELECT count(*) FILTER (WHERE b.val IS NULL),count(*) FILTER (WHERE b.val IS NOT NULL AND a.val->>'fingerprint'<>b.val->>'fingerprint')
      INTO v_novos,v_alterados
      FROM jsonb_array_elements(p_snapshot) a(val)
      LEFT JOIN jsonb_array_elements(v_m.baseline) b(val) ON a.val->>'id'=b.val->>'id';
    SELECT COALESCE(jsonb_agg(val),'[]'::jsonb) INTO v_baseline FROM (
      SELECT a.val FROM jsonb_array_elements(p_snapshot) a(val)
      UNION ALL SELECT b.val FROM jsonb_array_elements(v_m.baseline) b(val)
        WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p_snapshot) a(val) WHERE a.val->>'id'=b.val->>'id')
    ) q;
    -- Ausência nunca indica exclusão. Se o histórico exceder o teto, não avançar.
    IF jsonb_array_length(v_baseline)>1000 THEN p_estado:='limite';
    ELSE
      IF v_m.baseline_pronto AND v_novos+v_alterados>0 THEN
        INSERT INTO seguranca.projeto_monitoramento_eventos(monitoramento_id,empresa_id,novos,alterados)
          VALUES(p_id,v_m.empresa_id,v_novos,v_alterados);
      END IF;
      UPDATE seguranca.projeto_monitoramentos SET baseline=v_baseline,baseline_pronto=true,ultima_ok=now() WHERE id=p_id;
    END IF;
  END IF;
  UPDATE seguranca.projeto_monitoramentos SET lease=NULL,lease_ate=NULL,
    ultima_execucao=now(),ultimo_estado=p_estado,
    proxima_execucao=now()+CASE WHEN p_estado='ok' THEN interval '6 hours' ELSE interval '1 hour' END
    WHERE id=p_id;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.projeto_monitoramento_registrar(uuid,uuid,text,jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.projeto_monitoramento_registrar(uuid,uuid,text,jsonb) TO service_role;

-- Eventos aparecem no detector já existente; a atualização não marca disciplina concluída.
DO $migration$
DECLARE
  v_def text := pg_get_functiondef('public.agente_pendencias_detectar(uuid)'::regprocedure);
  v_marker text := '    -- ── Comercial ─────────────────────────────────────────────────────────';
  v_regras text := $rules$
    UNION ALL
    SELECT m.empresa_id,'arquivo_externo_alterado','prazos','medium',
      e.id,'monitoramento_externo',m.projeto_id,
      'Arquivos atualizados no ' || CASE WHEN m.drive_pasta_id IS NOT NULL THEN 'Google Drive' ELSE 'Autodesk' END,
      e.novos || ' novo(s), ' || e.alterados || ' alterado(s). Revise o andamento do projeto; não significa entrega concluída.',
      jsonb_build_object('novos',e.novos,'alterados',e.alterados,'observado_em',e.observado_em),
      '/projetos/' || m.projeto_id::text || '#arquivos',NULL,NULL::date
    FROM seguranca.projeto_monitoramento_eventos e
    JOIN seguranca.projeto_monitoramentos m ON m.id=e.monitoramento_id AND m.empresa_id=e.empresa_id
    WHERE (p_empresa IS NULL OR m.empresa_id=p_empresa)
      AND e.observado_em >= m.consentido_em AND e.observado_em > now()-interval '30 days'
      AND seguranca.projeto_monitoramento_elegivel(m.id)

$rules$;
BEGIN
  IF (length(v_def)-length(replace(v_def,v_marker,'')))/length(v_marker)<>1 THEN
    RAISE EXCEPTION 'Detector de pendências mudou: revisar monitoramento de projetos';
  END IF;
  EXECUTE replace(v_def,v_marker,v_regras||v_marker);
END;
$migration$;
