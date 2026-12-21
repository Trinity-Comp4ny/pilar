-- Agenda dos colegas (DECISOES 2026-12-01).
--
-- Todo mundo da empresa pode ver a agenda do Google de um colega, como no Google Agenda,
-- respeitando a escolha de cada um (quem conectou decide quem vê a própria agenda):
--   * 'ninguem'  : a agenda não aparece para os colegas;
--   * 'ocupado'  : os colegas veem só o horário, com o título "Ocupado" (padrão);
--   * 'detalhes' : os colegas veem horário e título.
-- Descrição, convidados, local e links nunca saem. A leitura é só por função (SECURITY
-- DEFINER, escopada à empresa de quem chama); a RLS da tabela segue só do dono.

ALTER TABLE public.google_agenda_conexoes
  ADD COLUMN IF NOT EXISTS compartilhamento text NOT NULL DEFAULT 'ocupado';

ALTER TABLE public.google_agenda_conexoes DROP CONSTRAINT IF EXISTS google_agenda_conexoes_compartilhamento_check;
ALTER TABLE public.google_agenda_conexoes
  ADD CONSTRAINT google_agenda_conexoes_compartilhamento_check
  CHECK (compartilhamento IN ('ninguem', 'ocupado', 'detalhes'));

-- Status da própria conexão, agora com a escolha de compartilhamento.
DROP FUNCTION IF EXISTS public.get_google_agenda_status();
CREATE FUNCTION public.get_google_agenda_status()
RETURNS TABLE(
  conectado boolean,
  google_email text,
  conectado_em timestamptz,
  sincronizado_em timestamptz,
  erro text,
  lembrete_minutos integer,
  compartilhamento text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT
    c.usuario_id IS NOT NULL,
    c.google_email,
    c.created_at,
    c.sincronizado_em,
    c.erro,
    COALESCE(c.lembrete_minutos, -1),
    COALESCE(c.compartilhamento, 'ocupado')
  FROM (SELECT auth.uid() AS uid) u
  LEFT JOIN public.google_agenda_conexoes c ON c.usuario_id = u.uid
  WHERE u.uid IS NOT NULL;
$function$;

REVOKE ALL ON FUNCTION public.get_google_agenda_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_google_agenda_status() TO authenticated;

-- Quem vê a própria agenda: a pessoa muda só a sua.
CREATE OR REPLACE FUNCTION public.set_google_agenda_compartilhamento(p_modo text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'não autenticado' USING ERRCODE = '42501';
  END IF;
  IF p_modo IS NULL OR p_modo NOT IN ('ninguem', 'ocupado', 'detalhes') THEN
    RAISE EXCEPTION 'modo inválido' USING ERRCODE = '22023';
  END IF;
  UPDATE public.google_agenda_conexoes
     SET compartilhamento = p_modo, updated_at = now()
   WHERE usuario_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Google Agenda não conectado' USING ERRCODE = 'P0002';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_google_agenda_compartilhamento(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_google_agenda_compartilhamento(text) TO authenticated;

-- Colegas da mesma empresa que abriram a agenda (para o seletor "Adicionar pessoa").
CREATE OR REPLACE FUNCTION public.listar_agendas_colegas()
RETURNS TABLE(usuario_id uuid, nome text, compartilhamento text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT
    c.usuario_id,
    COALESCE(
      NULLIF(btrim(p.nome), ''),
      NULLIF(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
      c.google_email
    ),
    c.compartilhamento
  FROM public.google_agenda_conexoes c
  LEFT JOIN public.pessoas p ON p.profile_id = c.usuario_id AND p.deleted_at IS NULL
  LEFT JOIN public.profiles pr ON pr.id = c.usuario_id
  WHERE auth.uid() IS NOT NULL
    AND c.usuario_id <> auth.uid()
    AND c.empresa_id = public.get_user_empresa_id()
    AND c.compartilhamento <> 'ninguem'
  ORDER BY 2;
$function$;

REVOKE ALL ON FUNCTION public.listar_agendas_colegas() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_agendas_colegas() TO authenticated;

-- Reuniões dos colegas escolhidos, numa janela. 'ocupado' devolve o título mascarado e
-- nada além de horário; 'ninguem' não devolve linha. Só da empresa de quem chama.
CREATE OR REPLACE FUNCTION public.eventos_agenda_colegas(
  p_usuario_ids uuid[],
  p_inicio timestamptz,
  p_fim timestamptz
)
RETURNS TABLE(
  id uuid,
  usuario_id uuid,
  titulo text,
  inicio timestamptz,
  fim timestamptz,
  dia_inteiro boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT
    e.id,
    e.usuario_id,
    CASE WHEN c.compartilhamento = 'detalhes' THEN e.titulo ELSE 'Ocupado' END,
    e.inicio,
    e.fim,
    e.dia_inteiro
  FROM public.agenda_eventos_google e
  JOIN public.google_agenda_conexoes c ON c.usuario_id = e.usuario_id
  WHERE auth.uid() IS NOT NULL
    AND e.usuario_id <> auth.uid()
    AND e.usuario_id = ANY (p_usuario_ids)
    AND cardinality(p_usuario_ids) <= 30
    AND e.empresa_id = public.get_user_empresa_id()
    AND c.empresa_id = e.empresa_id
    AND c.compartilhamento <> 'ninguem'
    AND e.inicio < p_fim
    AND e.fim > p_inicio
    AND p_fim - p_inicio <= interval '62 days'
  ORDER BY e.inicio
  LIMIT 2000;
$function$;

REVOKE ALL ON FUNCTION public.eventos_agenda_colegas(uuid[], timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.eventos_agenda_colegas(uuid[], timestamptz, timestamptz) TO authenticated;
