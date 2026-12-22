-- SPEC 191: quem encontra uma área bloqueada pede acesso e os administradores da empresa recebem um aviso.
-- Não concede nada: o papel e as permissões continuam sendo mudados pelo administrador em /admin.
CREATE FUNCTION public.pedir_acesso(p_recurso text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_empresa uuid := public.get_user_empresa_id();
  v_nome text;
  v_area text;
  v_tipo text;
BEGIN
  IF v_empresa IS NULL OR seguranca.eh_app_externo() THEN
    RAISE EXCEPTION 'sem empresa ativa' USING ERRCODE = '42501';
  END IF;
  -- O nome da área sai daqui, nunca do texto recebido: o aviso não carrega conteúdo de quem pede.
  v_area := CASE p_recurso
    WHEN 'dashboard' THEN 'Início' WHEN 'relatorios' THEN 'Relatórios' WHEN 'leads' THEN 'Leads'
    WHEN 'propostas' THEN 'Propostas' WHEN 'clientes' THEN 'Clientes' WHEN 'projetos' THEN 'Projetos'
    WHEN 'mapa' THEN 'Mapa' WHEN 'financeiro' THEN 'Financeiro' WHEN 'financeiro_folha' THEN 'Folha de pagamento'
    WHEN 'pessoas' THEN 'Equipe' WHEN 'metas' THEN 'Metas' WHEN 'portal_cliente' THEN 'Portal do cliente'
    WHEN 'ai_chat' THEN 'Agentes' WHEN 'timesheet' THEN 'Timesheet' WHEN 'obras' THEN 'Obras'
    WHEN 'obras_fornecedores' THEN 'Fornecedores' WHEN 'obras_clima' THEN 'Clima'
    WHEN 'obras_diario' THEN 'Diário de obra' WHEN 'obras_cronograma' THEN 'Cronograma da obra'
    WHEN 'obras_cotacoes' THEN 'Cotações' WHEN 'obras_estoque' THEN 'Estoque' WHEN 'obras_conta' THEN 'Conta da obra'
    WHEN 'obras_projeto' THEN 'Projeto da obra' WHEN 'projeto_arquivos' THEN 'Arquivos do projeto'
    WHEN 'estimativa_obra' THEN 'Estimativa de obra' WHEN 'admin_portal' THEN 'Administração'
    WHEN 'billing' THEN 'Assinatura' END;
  IF v_area IS NULL THEN
    RAISE EXCEPTION 'área desconhecida' USING ERRCODE = '22023';
  END IF;
  v_tipo := 'pedido_acesso_' || p_recurso;

  -- Duas abas abertas não geram dois avisos.
  PERFORM pg_advisory_xact_lock(hashtextextended(v_tipo || auth.uid()::text, 0));
  IF EXISTS (
    SELECT 1 FROM public.notificacoes n
    WHERE n.empresa_id = v_empresa AND n.tipo = v_tipo AND n.referencia_id = auth.uid()
      AND n.created_at > now() - interval '24 hours'
  ) THEN
    RAISE EXCEPTION 'Você já pediu este acesso hoje. O administrador recebeu o aviso.';
  END IF;

  SELECT COALESCE(NULLIF(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), 'Uma pessoa da equipe')
  INTO v_nome FROM public.profiles p WHERE p.id = auth.uid();

  RETURN public.notificar(
    v_empresa,
    ARRAY(SELECT p.id FROM public.profiles p
          WHERE p.empresa_id = v_empresa AND p.role = 'admin' AND p.desativado_em IS NULL AND p.id <> auth.uid()),
    v_tipo, 'sistema', 'medium',
    v_nome || ' pediu acesso a ' || v_area,
    'Em Administração, Usuários, você decide se libera.',
    'usuario', auth.uid(), '/admin?tab=usuarios'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.pedir_acesso(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pedir_acesso(text) TO authenticated;
