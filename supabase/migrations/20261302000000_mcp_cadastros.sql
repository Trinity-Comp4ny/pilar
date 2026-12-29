-- MCP: cadastros do dia a dia (clientes, propostas, disciplinas, obra e compras, documentos, pessoas)
-- num mecanismo só. A lista do que pode ser gravado mora em mcp_acao_def. A gravação roda com o
-- papel do próprio usuário, então vale o mesmo RLS da tela. Nada de dinheiro, envio ou exclusão.
CREATE TABLE seguranca.mcp_acao_grants (
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id uuid NOT NULL,
  dominio text NOT NULL,
  consent_id uuid NOT NULL,
  consent_granted_at timestamptz NOT NULL,
  habilitado_em timestamptz NOT NULL,
  revogado_em timestamptz,
  PRIMARY KEY (empresa_id, usuario_id, client_id, dominio)
);
ALTER TABLE seguranca.mcp_acao_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON seguranca.mcp_acao_grants FROM PUBLIC, anon, authenticated, service_role;

-- Módulo de acesso de cada domínio.
CREATE FUNCTION seguranca.mcp_acao_modulo(p_dominio text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
  SELECT CASE p_dominio WHEN 'clientes' THEN 'clientes' WHEN 'propostas' THEN 'propostas'
    WHEN 'disciplinas' THEN 'projetos' WHEN 'documentos' THEN 'projetos' WHEN 'obras' THEN 'obras'
    WHEN 'pessoas' THEN 'pessoas' END;
$$;

CREATE FUNCTION public.mcp_acao_def(p_acao text) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
  SELECT d.def::jsonb FROM (VALUES
    ('cliente_criar', '{"dominio":"clientes","tabela":"clientes","op":"criar","obrigatorias":["nome"],"colunas":["nome","sobrenome","email","contato","tipo_pessoa","origem","endereco"]}'),
    ('cliente_editar', '{"dominio":"clientes","tabela":"clientes","op":"editar","colunas":["nome","sobrenome","email","contato","tipo_pessoa","origem","endereco"]}'),
    ('proposta_criar', '{"dominio":"propostas","tabela":"propostas","op":"criar","obrigatorias":["titulo","tipo"],"autor":"created_by","colunas":["titulo","tipo","cliente_id","lead_id","prazo_estimado_dias","validade","localizacao","area_m2","observacao"]}'),
    ('proposta_editar', '{"dominio":"propostas","tabela":"propostas","op":"editar","colunas":["titulo","prazo_estimado_dias","validade","localizacao","area_m2","observacao"]}'),
    ('proposta_retorno', '{"dominio":"propostas","tabela":"proposta_retornos","op":"criar","obrigatorias":["proposta_id","tipo","canal","texto"],"autor":"autor_id","colunas":["proposta_id","tipo","canal","texto"]}'),
    ('disciplina_criar', '{"dominio":"disciplinas","tabela":"projeto_disciplinas","op":"criar","obrigatorias":["projeto_id","nome"],"colunas":["projeto_id","nome","descricao","data_inicio","data_fim","prioridade","horas_estimadas"]}'),
    ('disciplina_editar', '{"dominio":"disciplinas","tabela":"projeto_disciplinas","op":"editar","colunas":["status","data_inicio","data_fim","prioridade","observacoes","justificativa_atraso"]}'),
    ('cotacao_criar', '{"dominio":"obras","tabela":"obra_cotacao","op":"criar","obrigatorias":["obra_id","descricao","tipo"],"autor":"created_by","colunas":["obra_id","descricao","tipo","quantidade","unidade","prazo_necessidade","observacoes"]}'),
    ('cotacao_editar', '{"dominio":"obras","tabela":"obra_cotacao","op":"editar","colunas":["descricao","quantidade","unidade","prazo_necessidade","observacoes"]}'),
    ('material_criar', '{"dominio":"obras","tabela":"obra_material","op":"criar","obrigatorias":["obra_id","nome","unidade"],"autor":"created_by","colunas":["obra_id","nome","unidade","categoria"]}'),
    ('material_movimento', '{"dominio":"obras","tabela":"obra_material_mov","op":"criar","obrigatorias":["obra_id","obra_material_id","tipo","quantidade","data"],"autor":"created_by","colunas":["obra_id","obra_material_id","tipo","quantidade","data","observacoes"]}'),
    ('diario_criar', '{"dominio":"obras","tabela":"obra_rdo","op":"criar","obrigatorias":["obra_id","data"],"autor":"created_by","colunas":["obra_id","data","clima","condicao_trabalho","efetivo","atividades","ocorrencias","pendencias"]}'),
    ('diario_editar', '{"dominio":"obras","tabela":"obra_rdo","op":"editar","colunas":["clima","condicao_trabalho","efetivo","atividades","ocorrencias","pendencias"]}'),
    ('impedimento_criar', '{"dominio":"obras","tabela":"obra_rdo_impedimento","op":"criar","obrigatorias":["rdo_id","tipo","descricao"],"autor":"created_by","colunas":["rdo_id","tipo","descricao"]}'),
    ('obra_editar', '{"dominio":"obras","tabela":"obras","op":"editar","colunas":["status","data_inicio_prevista","data_fim_prevista","observacoes"]}'),
    ('documento_criar', '{"dominio":"documentos","tabela":"documentos","op":"criar","obrigatorias":["projeto_id","codigo","titulo"],"colunas":["projeto_id","codigo","titulo","disciplina_id"]}'),
    ('documento_editar', '{"dominio":"documentos","tabela":"documentos","op":"editar","colunas":["codigo","titulo"]}'),
    ('pessoa_editar', '{"dominio":"pessoas","tabela":"pessoas","op":"editar","colunas":["cargo","telefone","horas_semanais"]}')
  ) AS d(acao, def) WHERE d.acao = p_acao;
$$;
REVOKE ALL ON FUNCTION public.mcp_acao_def(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_acao_def(text) TO service_role;

CREATE FUNCTION public.mcp_acao_permissao(p_client_id uuid, p_dominio text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_empresa uuid:=public.get_user_empresa_id(); v_externo boolean:=seguranca.eh_app_externo();
        v_modulo text:=seguranca.mcp_acao_modulo(p_dominio);
BEGIN
  IF p_client_id IS NULL OR v_modulo IS NULL OR auth.uid() IS NULL OR v_empresa IS NULL
    OR NOT public.user_has_feature(v_modulo,'editor') THEN RETURN false; END IF;
  RETURN EXISTS (
    SELECT 1 FROM seguranca.mcp_acao_grants g
    JOIN auth.oauth_consents c ON c.id=g.consent_id AND c.user_id=g.usuario_id AND c.client_id=g.client_id
      AND c.granted_at=g.consent_granted_at AND c.revoked_at IS NULL
    JOIN auth.oauth_clients a ON a.id=c.client_id AND a.deleted_at IS NULL
    JOIN auth.sessions s ON s.user_id=g.usuario_id AND s.oauth_client_id=g.client_id
      AND s.created_at BETWEEN c.granted_at AND g.habilitado_em AND (s.not_after IS NULL OR s.not_after>now())
    WHERE g.empresa_id=v_empresa AND g.usuario_id=auth.uid() AND g.client_id=p_client_id
      AND g.dominio=p_dominio AND g.revogado_em IS NULL
      AND (NOT v_externo OR (s.id::text=auth.jwt()->>'session_id' AND auth.jwt()->>'client_id'=p_client_id::text))
  );
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_acao_permissao(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_acao_permissao(uuid,text) TO authenticated;

CREATE FUNCTION public.mcp_acao_definir_permissao(p_client_id uuid,p_dominio text,p_permitir boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_empresa uuid:=public.get_user_empresa_id(); v_usuario uuid:=auth.uid();
        v_modulo text:=seguranca.mcp_acao_modulo(p_dominio);
        v_consent_id uuid; v_granted_at timestamptz; v_now timestamptz;
BEGIN
  IF v_usuario IS NULL OR v_empresa IS NULL OR p_client_id IS NULL OR p_permitir IS NULL OR v_modulo IS NULL
    OR seguranca.eh_app_externo() OR NOT seguranca.mcp_sessao_ativa(NULL)
  THEN RAISE EXCEPTION 'Sessão humana necessária' USING ERRCODE='42501'; END IF;
  IF NOT p_permitir THEN
    UPDATE seguranca.mcp_acao_grants SET revogado_em=clock_timestamp()
      WHERE empresa_id=v_empresa AND usuario_id=v_usuario AND client_id=p_client_id AND dominio=p_dominio
        AND revogado_em IS NULL;
    RETURN false;
  END IF;
  IF NOT public.user_has_feature(v_modulo,'editor') THEN
    RAISE EXCEPTION 'Sem acesso' USING ERRCODE='42501'; END IF;
  SELECT c.id,c.granted_at INTO v_consent_id,v_granted_at
    FROM auth.oauth_consents c JOIN auth.oauth_clients a ON a.id=c.client_id AND a.deleted_at IS NULL
    WHERE c.user_id=v_usuario AND c.client_id=p_client_id AND c.revoked_at IS NULL
    ORDER BY c.granted_at DESC LIMIT 1 FOR SHARE OF c,a;
  v_now:=clock_timestamp();
  IF v_consent_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM auth.sessions s WHERE s.user_id=v_usuario AND s.oauth_client_id=p_client_id
      AND s.created_at BETWEEN v_granted_at AND v_now AND (s.not_after IS NULL OR s.not_after>v_now)
  ) THEN RAISE EXCEPTION 'Reconecte o app' USING ERRCODE='42501'; END IF;
  INSERT INTO seguranca.mcp_acao_grants(empresa_id,usuario_id,client_id,dominio,consent_id,consent_granted_at,habilitado_em)
  VALUES(v_empresa,v_usuario,p_client_id,p_dominio,v_consent_id,v_granted_at,v_now)
  ON CONFLICT (empresa_id,usuario_id,client_id,dominio) DO UPDATE SET
    consent_id=EXCLUDED.consent_id,consent_granted_at=EXCLUDED.consent_granted_at,
    habilitado_em=EXCLUDED.habilitado_em,revogado_em=NULL;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_acao_definir_permissao(uuid,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_acao_definir_permissao(uuid,text,boolean) TO authenticated;

-- As exigências num lugar só. Devolve o consentimento usado, para preparar e aplicar conferirem.
CREATE FUNCTION public.mcp_acao_abrir(p_empresa uuid,p_usuario uuid,p_client uuid,p_session uuid,p_dominio text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_consent auth.oauth_consents%ROWTYPE;
  v_grant seguranca.mcp_acao_grants%ROWTYPE;
  v_modulo text:=seguranca.mcp_acao_modulo(p_dominio);
BEGIN
  SELECT c.* INTO v_consent FROM auth.oauth_consents c JOIN auth.oauth_clients a
    ON a.id=c.client_id AND a.deleted_at IS NULL
    WHERE c.user_id=p_usuario AND c.client_id=p_client AND c.revoked_at IS NULL
    ORDER BY c.granted_at DESC LIMIT 1 FOR SHARE OF c,a;
  IF NOT FOUND THEN RAISE EXCEPTION 'Consentimento indisponível' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_grant FROM seguranca.mcp_acao_grants g
    WHERE g.empresa_id=p_empresa AND g.usuario_id=p_usuario AND g.client_id=p_client AND g.dominio=p_dominio
      AND g.consent_id=v_consent.id AND g.consent_granted_at=v_consent.granted_at AND g.revogado_em IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Permissão indisponível' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM auth.sessions s WHERE s.id=p_session AND s.user_id=p_usuario
    AND s.oauth_client_id=p_client AND s.created_at BETWEEN v_consent.granted_at AND v_grant.habilitado_em
    AND (s.not_after IS NULL OR s.not_after>clock_timestamp()) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sessão OAuth indisponível' USING ERRCODE='42501'; END IF;
  -- Gatilhos e user_has_feature leem quem está autenticado: o dono do pedido, sem a marca de app externo.
  PERFORM set_config('request.jwt.claims',
    jsonb_build_object('sub',p_usuario,'session_id',p_session,'role','authenticated')::text,true);
  PERFORM 1 FROM public.profiles p JOIN public.empresas e ON e.id=p.empresa_id
    WHERE p.id=p_usuario AND p.empresa_id=p_empresa AND p.desativado_em IS NULL
      AND e.deleted_at IS NULL AND e.leitura_desde IS NULL
      AND (v_modulo=ANY(public._universal_features()) OR e.features->v_modulo='true'::jsonb OR p.role='ultra_admin')
    FOR SHARE OF p,e;
  IF NOT FOUND OR NOT public.user_has_feature(v_modulo,'editor')
    OR EXISTS(SELECT 1 FROM public.impersonation_sessions i WHERE i.admin_id=p_usuario AND i.ended_at IS NULL AND i.expires_at>clock_timestamp())
  THEN RAISE EXCEPTION 'Sem acesso' USING ERRCODE='42501'; END IF;
  IF public.empresa_assinatura_suspensa(p_empresa) THEN RAISE EXCEPTION 'Escritório indisponível' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('consent_id',v_consent.id,'habilitado_em',v_grant.habilitado_em);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_acao_abrir(uuid,uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_acao_abrir(uuid,uuid,uuid,uuid,text) TO service_role;

CREATE FUNCTION seguranca.tem_coluna(p_tabela text,p_coluna text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS(SELECT 1 FROM pg_catalog.pg_attribute a
    WHERE a.attrelid=to_regclass('public.'||quote_ident(p_tabela)) AND a.attname=p_coluna AND NOT a.attisdropped);
$$;
REVOKE ALL ON FUNCTION seguranca.tem_coluna(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION seguranca.tem_coluna(text,text) TO service_role;

-- Uma linha visível para quem chama, só com as colunas pedidas e um nome para mostrar.
CREATE FUNCTION public.mcp_acao_ler(p_tabela text,p_id uuid,p_colunas text[],p_empresa uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE
  v_papel name:=current_user;
  v_rotulo text:=CASE p_tabela WHEN 'propostas' THEN 'titulo' WHEN 'documentos' THEN 'titulo'
    WHEN 'obra_cotacao' THEN 'descricao' WHEN 'obra_rdo' THEN 'data' WHEN 'obra_rdo_impedimento' THEN 'descricao'
    WHEN 'proposta_retornos' THEN 'texto' WHEN 'obra_material_mov' THEN 'tipo' ELSE 'nome' END;
  v_filtro text:='';
  v_linha jsonb;
BEGIN
  IF seguranca.tem_coluna(p_tabela,'empresa_id') THEN v_filtro:=' AND t.empresa_id=$2'; END IF;
  IF seguranca.tem_coluna(p_tabela,'deleted_at') THEN v_filtro:=v_filtro||' AND t.deleted_at IS NULL'; END IF;
  SET LOCAL ROLE authenticated;
  EXECUTE format('SELECT to_jsonb(s) FROM (SELECT %s, t.%I::text AS rotulo FROM public.%I t WHERE t.id=$1%s) s',
    (SELECT string_agg('t.'||quote_ident(c),', ') FROM unnest(p_colunas) c), v_rotulo, p_tabela, v_filtro)
    INTO v_linha USING p_id,p_empresa;
  EXECUTE format('SET LOCAL ROLE %I',v_papel);
  RETURN v_linha;
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_acao_ler(text,uuid,text[],uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_acao_ler(text,uuid,text[],uuid) TO service_role;

-- A gravação, com o papel do usuário: o RLS da tela decide.
CREATE FUNCTION public.mcp_acao_gravar(p_acao text,p_id uuid,p_dados jsonb,p_empresa uuid,p_usuario uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE
  v_papel name:=current_user;
  v_def jsonb:=public.mcp_acao_def(p_acao);
  v_tabela text:=v_def->>'tabela';
  v_dados jsonb:=p_dados;
  v_cols text[];
  v_id uuid;
  v_atual jsonb;
BEGIN
  IF v_def IS NULL THEN RAISE EXCEPTION 'Ação inválida' USING ERRCODE='22023'; END IF;
  IF v_def->>'op'='criar' THEN
    IF seguranca.tem_coluna(v_tabela,'empresa_id') THEN v_dados:=v_dados||jsonb_build_object('empresa_id',p_empresa); END IF;
    IF v_def ? 'autor' THEN v_dados:=v_dados||jsonb_build_object(v_def->>'autor',p_usuario); END IF;
  END IF;
  SELECT array_agg(k) INTO v_cols FROM jsonb_object_keys(v_dados) k;
  SET LOCAL ROLE authenticated;
  IF v_tabela='documentos' THEN
    -- documentos só se grava pela função da tela.
    IF p_id IS NOT NULL THEN
      SELECT to_jsonb(s) INTO v_atual FROM (SELECT projeto_id,codigo,titulo,disciplina_id FROM public.documentos WHERE id=p_id) s;
      v_dados:=v_atual||v_dados;
    END IF;
    v_id:=public.documento_salvar((v_dados->>'projeto_id')::uuid,v_dados->>'codigo',v_dados->>'titulo',
      (v_dados->>'disciplina_id')::uuid,p_id);
  ELSIF p_id IS NULL THEN
    EXECUTE format('INSERT INTO public.%I (%s) SELECT %s FROM jsonb_populate_record(NULL::public.%I,$1) r RETURNING id',
      v_tabela,
      (SELECT string_agg(quote_ident(c),', ') FROM unnest(v_cols) c),
      (SELECT string_agg('r.'||quote_ident(c),', ') FROM unnest(v_cols) c), v_tabela)
      INTO v_id USING v_dados;
  ELSE
    EXECUTE format('UPDATE public.%I t SET %s FROM jsonb_populate_record(NULL::public.%I,$1) r WHERE t.id=$2 RETURNING t.id',
      v_tabela,
      (SELECT string_agg(quote_ident(c)||'=r.'||quote_ident(c),', ') FROM unnest(v_cols) c), v_tabela)
      INTO v_id USING v_dados,p_id;
  END IF;
  EXECUTE format('SET LOCAL ROLE %I',v_papel);
  IF v_id IS NULL THEN RAISE EXCEPTION 'Sem permissão para gravar' USING ERRCODE='42501'; END IF;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_acao_gravar(text,uuid,jsonb,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_acao_gravar(text,uuid,jsonb,uuid,uuid) TO service_role;

CREATE FUNCTION public.mcp_acao_registrar(p_empresa uuid,p_usuario uuid,p_chave text,p_input jsonb,p_result jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_run public.agent_runs%ROWTYPE;
BEGIN
  INSERT INTO public.agent_runs(empresa_id,created_by,agent_type,status,entity_type,idempotency_key,input,result)
  VALUES(p_empresa,p_usuario,'mcp_acao','pending_review',p_result->>'dominio',p_chave,p_input,p_result)
  ON CONFLICT (empresa_id,idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING RETURNING * INTO v_run;
  IF NOT FOUND THEN
    SELECT * INTO v_run FROM public.agent_runs WHERE empresa_id=p_empresa AND created_by=p_usuario
      AND agent_type='mcp_acao' AND idempotency_key=p_chave;
  END IF;
  IF v_run.id IS NULL OR v_run.input->'pedido' IS DISTINCT FROM p_input->'pedido'
    OR v_run.input->>'consent_id' IS DISTINCT FROM p_input->>'consent_id'
    OR v_run.input->>'grant_habilitado_em' IS DISTINCT FROM p_input->>'grant_habilitado_em'
  THEN RAISE EXCEPTION 'Chave indisponível' USING ERRCODE='22023'; END IF;
  RETURN jsonb_build_object('id',v_run.id,'status',v_run.status,'mudanca',v_run.result,
    'pode_confirmar_na_conversa',1 + seguranca.mcp_conversa_usadas(p_usuario) <= 5);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_acao_registrar(uuid,uuid,text,jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_acao_registrar(uuid,uuid,text,jsonb,jsonb) TO service_role;

CREATE FUNCTION public.mcp_acao_preparar(p_acao text,p_id uuid,p_dados jsonb,p_quem jsonb,p_session_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  v_empresa uuid:=(p_quem->>'empresa_id')::uuid;
  v_usuario uuid:=(p_quem->>'usuario_id')::uuid;
  v_client uuid:=(p_quem->>'client_id')::uuid;
  v_chave uuid:=(p_quem->>'chave_requisicao')::uuid;
  v_def jsonb:=public.mcp_acao_def(p_acao);
  v_cols text[];
  v_exigido jsonb;
  v_ref record;
  v_nomes jsonb:='{}';
  v_linha jsonb;
  v_antes jsonb;
  v_titulo text;
BEGIN
  IF v_def IS NULL OR v_empresa IS NULL OR v_usuario IS NULL OR v_client IS NULL OR v_chave IS NULL OR p_session_id IS NULL
    OR p_dados IS NULL OR jsonb_typeof(p_dados)<>'object' OR p_dados='{}'::jsonb OR length(p_dados::text)>8000
    OR (v_def->>'op'='criar') <> (p_id IS NULL)
    OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_dados) k WHERE NOT (v_def->'colunas') ? k)
    OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(COALESCE(v_def->'obrigatorias','[]')) o
       WHERE NULLIF(btrim(p_dados->>o),'') IS NULL)
    -- Colunas de texto livre no banco, com lista fechada na tela.
    OR (v_def->>'tabela'='projeto_disciplinas' AND (
      (p_dados ? 'status' AND COALESCE(p_dados->>'status','') NOT IN ('Não Iniciado','Em Andamento','Concluído'))
      OR (p_dados->>'prioridade' IS NOT NULL AND p_dados->>'prioridade' NOT IN ('Alta','Media','Baixa'))))
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  v_exigido:=public.mcp_acao_abrir(v_empresa,v_usuario,v_client,p_session_id,v_def->>'dominio');
  SELECT array_agg(k) INTO v_cols FROM jsonb_object_keys(p_dados) k;

  -- Toda referência precisa ser do mesmo escritório e visível para o usuário.
  FOR v_ref IN SELECT d.key AS coluna, d.value AS id, m.tabela FROM jsonb_each_text(p_dados) d
    JOIN (VALUES ('cliente_id','clientes'),('lead_id','leads'),('projeto_id','projetos'),('obra_id','obras'),
      ('obra_material_id','obra_material'),('rdo_id','obra_rdo'),('proposta_id','propostas'),
      ('disciplina_id','projeto_disciplinas')) AS m(coluna,tabela) ON m.coluna=d.key
    WHERE d.value IS NOT NULL
  LOOP
    v_linha:=public.mcp_acao_ler(v_ref.tabela,v_ref.id::uuid,ARRAY['id'],v_empresa);
    IF v_linha IS NULL THEN RAISE EXCEPTION 'Registro relacionado indisponível' USING ERRCODE='22023'; END IF;
    v_nomes:=v_nomes||jsonb_build_object(v_ref.coluna,v_linha->>'rotulo');
  END LOOP;
  IF p_dados ? 'obra_material_id' AND public.mcp_acao_ler('obra_material',(p_dados->>'obra_material_id')::uuid,
       ARRAY['obra_id'],v_empresa)->>'obra_id' IS DISTINCT FROM p_dados->>'obra_id'
  THEN RAISE EXCEPTION 'Material de outra obra' USING ERRCODE='22023'; END IF;

  IF p_id IS NOT NULL THEN
    v_linha:=public.mcp_acao_ler(v_def->>'tabela',p_id,v_cols,v_empresa);
    IF v_linha IS NULL THEN RAISE EXCEPTION 'Registro indisponível' USING ERRCODE='22023'; END IF;
    v_titulo:=v_linha->>'rotulo';
    v_antes:=v_linha-'rotulo';
  END IF;

  -- Ensaio: grava e desfaz na hora, para o erro aparecer antes de o usuário confirmar.
  BEGIN
    PERFORM public.mcp_acao_gravar(p_acao,p_id,p_dados,v_empresa,v_usuario);
    RAISE EXCEPTION USING ERRCODE='P0099';
  EXCEPTION WHEN SQLSTATE 'P0099' THEN NULL;
  END;

  RETURN public.mcp_acao_registrar(v_empresa,v_usuario,
    'mcp-acao:'||v_usuario::text||':'||v_client::text||':'||v_chave::text,
    jsonb_build_object('origem','mcp','client_id',v_client,'session_id',p_session_id,
      'consent_id',v_exigido->>'consent_id','grant_habilitado_em',v_exigido->>'habilitado_em',
      'pedido',jsonb_build_object('acao',p_acao,'id',p_id,'dados',p_dados)),
    jsonb_build_object('acao',p_acao,'dominio',v_def->>'dominio','registro_id',p_id,
      'titulo',COALESCE(v_titulo,p_dados->>'nome',p_dados->>'titulo',p_dados->>'descricao',p_dados->>'texto',p_dados->>'data',p_dados->>'tipo'),
      'antes',v_antes,'depois',p_dados,'nomes',v_nomes));
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_acao_preparar(text,uuid,jsonb,jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_acao_preparar(text,uuid,jsonb,jsonb,uuid) TO service_role;

-- Trava o pedido e revalida tudo antes de gravar.
CREATE FUNCTION public.mcp_acao_travar(p_run_id uuid,p_usuario uuid,p_client_id uuid,p_session_id uuid,p_aprovar boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_run public.agent_runs%ROWTYPE; v_exigido jsonb;
BEGIN
  IF p_run_id IS NULL OR p_usuario IS NULL OR p_client_id IS NULL OR p_session_id IS NULL
  THEN RAISE EXCEPTION 'Solicitação inválida' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('mcp-conversa:'||p_usuario::text,0));
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND created_by=p_usuario
    AND agent_type='mcp_acao' AND input->>'client_id'=p_client_id::text
    AND input->>'session_id'=p_session_id::text FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação indisponível' USING ERRCODE='42501'; END IF;
  IF v_run.status='executed' THEN RETURN jsonb_build_object('status','executed'); END IF;
  IF NOT COALESCE(p_aprovar,false) THEN
    IF v_run.status='pending_review' THEN
      UPDATE public.agent_runs SET status='rejected',reviewed_by=p_usuario,reviewed_at=now() WHERE id=v_run.id;
      INSERT INTO public.agent_actions(run_id,tool_name,args,result)
        VALUES(v_run.id,'mcp_acao','{}',jsonb_build_object('status','rejected','via','conversa'));
    END IF;
    RETURN jsonb_build_object('status','rejected');
  END IF;
  IF v_run.status<>'pending_review' OR v_run.created_at < now()-interval '15 minutes'
  THEN RAISE EXCEPTION 'Solicitação encerrada' USING ERRCODE='22023'; END IF;
  IF 1 + seguranca.mcp_conversa_usadas(p_usuario) > 5 THEN RETURN jsonb_build_object('status','limite'); END IF;
  v_exigido:=public.mcp_acao_abrir(v_run.empresa_id,p_usuario,p_client_id,p_session_id,v_run.result->>'dominio');
  IF v_run.input->>'consent_id' IS DISTINCT FROM v_exigido->>'consent_id'
    OR v_run.input->>'grant_habilitado_em' IS DISTINCT FROM v_exigido->>'habilitado_em'
  THEN RAISE EXCEPTION 'Permissão revogada' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('status','seguir','empresa_id',v_run.empresa_id,'pedido',v_run.input->'pedido',
    'antes',v_run.result->'antes');
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_acao_travar(uuid,uuid,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_acao_travar(uuid,uuid,uuid,uuid,boolean) TO service_role;

CREATE FUNCTION public.mcp_acao_concluir(p_run_id uuid,p_usuario uuid,p_registro uuid,p_gravado jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_result jsonb; v_def jsonb; v_foto jsonb;
BEGIN
  SELECT public.mcp_acao_def(result->>'acao') INTO v_def FROM public.agent_runs
    WHERE id=p_run_id AND created_by=p_usuario AND agent_type='mcp_acao';
  -- Criação guarda o registro inteiro: desfazer só vale se nada nele mudou.
  IF v_def->>'op'='criar' THEN
    EXECUTE format('SELECT to_jsonb(t) - ''updated_at'' - ''updated_by'' FROM public.%I t WHERE t.id=$1',v_def->>'tabela')
      INTO v_foto USING p_registro;
  END IF;
  UPDATE public.agent_runs SET status='executed',reviewed_by=p_usuario,reviewed_at=now(),
      result=result||jsonb_build_object('registro_id',p_registro,'gravado',p_gravado,'foto',v_foto,'via','conversa')
    WHERE id=p_run_id AND created_by=p_usuario AND agent_type='mcp_acao' AND status='pending_review'
    RETURNING result INTO v_result;
  IF NOT FOUND THEN RAISE EXCEPTION 'Solicitação encerrada' USING ERRCODE='22023'; END IF;
  INSERT INTO public.agent_actions(run_id,tool_name,args,result)
    VALUES(p_run_id,'mcp_acao',v_result,jsonb_build_object('status','executed','via','conversa','registro_id',p_registro));
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_acao_concluir(uuid,uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_acao_concluir(uuid,uuid,uuid,jsonb) TO service_role;

CREATE FUNCTION public.mcp_acao_confirmar(p_run_id uuid,p_usuario uuid,p_client_id uuid,p_session_id uuid,p_aprovar boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  v_t jsonb; v_pedido jsonb; v_def jsonb; v_empresa uuid; v_id uuid; v_cols text[]; v_atual jsonb;
BEGIN
  v_t:=public.mcp_acao_travar(p_run_id,p_usuario,p_client_id,p_session_id,p_aprovar);
  IF v_t->>'status'<>'seguir' THEN RETURN v_t; END IF;
  v_pedido:=v_t->'pedido';
  v_def:=public.mcp_acao_def(v_pedido->>'acao');
  v_empresa:=(v_t->>'empresa_id')::uuid;
  v_id:=(v_pedido->>'id')::uuid;
  SELECT array_agg(k) INTO v_cols FROM jsonb_object_keys(v_pedido->'dados') k;
  IF v_id IS NOT NULL THEN
    v_atual:=public.mcp_acao_ler(v_def->>'tabela',v_id,v_cols,v_empresa)-'rotulo';
    IF v_atual IS DISTINCT FROM v_t->'antes' THEN
      RAISE EXCEPTION 'O registro mudou; solicite nova revisão' USING ERRCODE='40001'; END IF;
  END IF;
  v_id:=public.mcp_acao_gravar(v_pedido->>'acao',v_id,v_pedido->'dados',v_empresa,p_usuario);
  PERFORM public.mcp_acao_concluir(p_run_id,p_usuario,v_id,
    public.mcp_acao_ler(v_def->>'tabela',v_id,v_cols,v_empresa)-'rotulo');
  RETURN jsonb_build_object('status','executed','registro_id',v_id);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_acao_confirmar(uuid,uuid,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_acao_confirmar(uuid,uuid,uuid,uuid,boolean) TO service_role;

-- Listas curtas para o app achar o UUID. Só colunas sem dinheiro nem dado pessoal sensível.
CREATE FUNCTION public.mcp_acao_buscar(p_tipo text,p_texto text,p_pai uuid,p_quem jsonb,p_session_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE
  v_papel name:=current_user;
  v_empresa uuid:=(p_quem->>'empresa_id')::uuid;
  v record;
  v_sql text;
  v_lista jsonb;
BEGIN
  SELECT * INTO v FROM (VALUES
    ('obras','obras','obras','id, nome, status, data_inicio_prevista, data_fim_prevista','nome',NULL),
    ('cotacoes','obras','obra_cotacao','id, descricao, tipo, status, quantidade, unidade, prazo_necessidade','descricao','obra_id'),
    ('materiais','obras','obra_material','id, nome, unidade, categoria','nome','obra_id'),
    ('diarios','obras','obra_rdo','id, data, clima, condicao_trabalho, efetivo, atividades, pendencias','atividades','obra_id'),
    ('documentos','documentos','documentos','id, codigo, titulo','titulo','projeto_id'),
    ('pessoas','pessoas','pessoas','id, nome, cargo, status, horas_semanais','nome',NULL)
  ) AS t(tipo,dominio,tabela,colunas,busca,pai) WHERE t.tipo=p_tipo;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tipo inválido' USING ERRCODE='22023'; END IF;
  PERFORM public.mcp_acao_abrir(v_empresa,(p_quem->>'usuario_id')::uuid,(p_quem->>'client_id')::uuid,p_session_id,v.dominio);
  v_sql:=format('SELECT %s FROM public.%I WHERE empresa_id=$1 AND ($2::text IS NULL OR %I ILIKE ''%%''||$2||''%%'')',
    v.colunas,v.tabela,v.busca);
  IF v.pai IS NOT NULL THEN v_sql:=v_sql||format(' AND ($3::uuid IS NULL OR %I=$3)',v.pai); END IF;
  IF seguranca.tem_coluna(v.tabela,'deleted_at') THEN v_sql:=v_sql||' AND deleted_at IS NULL'; END IF;
  SET LOCAL ROLE authenticated;
  EXECUTE format('SELECT COALESCE(jsonb_agg(to_jsonb(s)),''[]'') FROM (%s ORDER BY id DESC LIMIT 30) s',v_sql)
    INTO v_lista USING v_empresa,NULLIF(btrim(p_texto),''),p_pai;
  EXECUTE format('SET LOCAL ROLE %I',v_papel);
  RETURN v_lista;
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_acao_buscar(text,text,uuid,jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_acao_buscar(text,text,uuid,jsonb,uuid) TO service_role;

CREATE FUNCTION public.mcp_acao_gravar_documento(p_id uuid,p_antes jsonb)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
BEGIN
  PERFORM public.documento_salvar(d.projeto_id,COALESCE(p_antes->>'codigo',d.codigo),
    COALESCE(p_antes->>'titulo',d.titulo),d.disciplina_id,d.id)
  FROM public.documentos d WHERE d.id=p_id;
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_acao_gravar_documento(uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;

-- Desfazer é humano, na Pilar, e só vale se ninguém mexeu depois.
CREATE FUNCTION public.mcp_acao_desfazer(p_run_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE
  v_usuario uuid:=auth.uid(); v_empresa uuid:=public.get_user_empresa_id();
  v_run public.agent_runs%ROWTYPE; v_def jsonb; v_tabela text; v_id uuid; v_filtro text; v_atual jsonb;
  v_cols text[]; v_gravado jsonb; v_fk record; v_tem boolean;
BEGIN
  IF v_usuario IS NULL OR v_empresa IS NULL OR p_run_id IS NULL OR seguranca.eh_app_externo()
    OR NOT seguranca.mcp_sessao_ativa(NULL)
  THEN RAISE EXCEPTION 'Sessão humana autorizada necessária' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_run FROM public.agent_runs WHERE id=p_run_id AND empresa_id=v_empresa
    AND created_by=v_usuario AND agent_type='mcp_acao' AND status='executed' FOR UPDATE;
  IF NOT FOUND OR v_run.result ? 'desfeito_em' THEN RAISE EXCEPTION 'Nada a desfazer' USING ERRCODE='22023'; END IF;
  IF NOT public.user_has_feature(seguranca.mcp_acao_modulo(v_run.result->>'dominio'),'editor')
    OR public.empresa_assinatura_suspensa(v_empresa)
  THEN RAISE EXCEPTION 'Sem acesso' USING ERRCODE='42501'; END IF;
  v_def:=public.mcp_acao_def(v_run.result->>'acao');
  v_tabela:=v_def->>'tabela';
  v_id:=(v_run.result->>'registro_id')::uuid;
  v_gravado:=v_run.result->'gravado';
  SELECT array_agg(k) INTO v_cols FROM jsonb_object_keys(v_gravado) k;
  v_filtro:=CASE WHEN seguranca.tem_coluna(v_tabela,'deleted_at') THEN ' AND deleted_at IS NULL' ELSE '' END;
  EXECUTE format('SELECT to_jsonb(t) - ''updated_at'' - ''updated_by'' FROM public.%I t WHERE t.id=$1%s FOR UPDATE',
    v_tabela,v_filtro) INTO v_atual USING v_id;
  -- Editar compara só o que o pedido gravou; criar compara o registro inteiro.
  IF v_atual IS NULL
    OR (v_def->>'op'='editar' AND EXISTS(SELECT 1 FROM jsonb_each(v_gravado) g WHERE v_atual->g.key IS DISTINCT FROM g.value))
    OR (v_def->>'op'='criar' AND v_atual IS DISTINCT FROM v_run.result->'foto')
  THEN RAISE EXCEPTION 'Esse registro já mudou' USING ERRCODE='40001'; END IF;

  IF v_def->>'op'='editar' THEN
    IF v_tabela='documentos' THEN
      PERFORM public.mcp_acao_gravar_documento(v_id,v_run.result->'antes');
    ELSE
      EXECUTE format('UPDATE public.%I t SET %s FROM jsonb_populate_record(NULL::public.%I,$1) r WHERE t.id=$2',
        v_tabela,(SELECT string_agg(quote_ident(c)||'=r.'||quote_ident(c),', ') FROM unnest(v_cols) c),v_tabela)
        USING v_run.result->'antes',v_id;
    END IF;
  ELSIF v_tabela='documentos' THEN
    PERFORM public.documento_excluir(v_id);
  ELSIF seguranca.tem_coluna(v_tabela,'deleted_at') THEN
    EXECUTE format('UPDATE public.%I SET deleted_at=now() WHERE id=$1',v_tabela) USING v_id;
  ELSE
    -- Sem lixeira: só apaga se nada foi pendurado no registro depois.
    FOR v_fk IN SELECT c.conrelid::regclass::text AS tabela, a.attname AS coluna FROM pg_catalog.pg_constraint c
      JOIN pg_catalog.pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
      WHERE c.contype='f' AND c.confrelid=to_regclass('public.'||v_tabela) AND cardinality(c.conkey)=1
    LOOP
      EXECUTE format('SELECT EXISTS(SELECT 1 FROM %s WHERE %I=$1)',v_fk.tabela,v_fk.coluna) INTO v_tem USING v_id;
      IF v_tem THEN RAISE EXCEPTION 'Já há itens ligados a esse registro; apague pela tela' USING ERRCODE='40001'; END IF;
    END LOOP;
    EXECUTE format('DELETE FROM public.%I WHERE id=$1',v_tabela) USING v_id;
  END IF;
  UPDATE public.agent_runs SET result=v_run.result||jsonb_build_object('desfeito_em',now()) WHERE id=v_run.id;
  INSERT INTO public.agent_actions(run_id,tool_name,args,result)
    VALUES(v_run.id,'mcp_acao_desfazer','{}',jsonb_build_object('registro_id',v_id));
  RETURN jsonb_build_object('status','desfeito','quantidade',1);
END;
$$;
REVOKE ALL ON FUNCTION public.mcp_acao_desfazer(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mcp_acao_desfazer(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION seguranca.mcp_conversa_usadas(p_usuario uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT COALESCE(sum(CASE WHEN jsonb_typeof(r.result->'itens')='array'
      THEN jsonb_array_length(r.result->'itens') ELSE 1 END),0)::integer
  FROM public.agent_runs r
  WHERE r.created_by=p_usuario AND r.status='executed' AND r.result->>'via'='conversa'
    AND r.agent_type IN ('mcp_tarefa_status','mcp_projeto_status','mcp_tarefa_edicao','mcp_lead','mcp_acao')
    AND r.reviewed_at > now() - interval '5 minutes';
$$;

CREATE POLICY mcp_acao_runs_select ON public.agent_runs AS RESTRICTIVE FOR SELECT TO authenticated
  USING(agent_type<>'mcp_acao' OR (created_by=(SELECT auth.uid()) AND NOT (SELECT seguranca.eh_app_externo())));
CREATE POLICY mcp_acao_runs_insert ON public.agent_runs AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK(agent_type<>'mcp_acao');
CREATE POLICY mcp_acao_runs_update ON public.agent_runs AS RESTRICTIVE FOR UPDATE TO authenticated
  USING(agent_type<>'mcp_acao') WITH CHECK(agent_type<>'mcp_acao');
CREATE POLICY mcp_acao_runs_delete ON public.agent_runs AS RESTRICTIVE FOR DELETE TO authenticated
  USING(agent_type<>'mcp_acao');

CREATE OR REPLACE FUNCTION seguranca.mcp_agent_action_insert_permitido(p_run_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
BEGIN
  IF v_empresa IS NULL OR auth.uid() IS NULL OR p_run_id IS NULL
    OR seguranca.eh_app_externo()
  THEN RETURN false; END IF;
  RETURN NOT EXISTS (
    SELECT 1 FROM public.agent_runs r
    WHERE r.id = p_run_id AND r.empresa_id = v_empresa
      AND r.agent_type IN ('mcp_lancamento_financeiro', 'mcp_projeto_status', 'mcp_tarefa_status', 'mcp_tarefa_edicao', 'mcp_lead', 'mcp_acao')
  );
END;
$$;
