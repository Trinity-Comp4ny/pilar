-- SPEC 174, fase 2: etapas da leitura (log ao vivo) e aviso quando a obra termina de ser lida.
-- Quem escreve é o servidor de leitura (service_role); a empresa só lê.

CREATE TABLE public.obra_projeto_etapa (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  obra_id uuid NOT NULL REFERENCES public.obras(id) ON DELETE CASCADE,
  texto text NOT NULL,
  detalhe text,
  estado text NOT NULL DEFAULT 'ok' CHECK (estado IN ('ok', 'agora', 'alerta')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX obra_projeto_etapa_obra ON public.obra_projeto_etapa (obra_id, created_at);
CREATE INDEX obra_projeto_etapa_empresa ON public.obra_projeto_etapa (empresa_id);

ALTER TABLE public.obra_projeto_etapa ENABLE ROW LEVEL SECURITY;

CREATE POLICY obra_projeto_etapa_select ON public.obra_projeto_etapa
  FOR SELECT TO authenticated USING (empresa_id = (SELECT public.get_user_empresa_id()));

REVOKE ALL ON public.obra_projeto_etapa FROM public, anon, authenticated;
GRANT SELECT ON public.obra_projeto_etapa TO authenticated;
GRANT ALL ON public.obra_projeto_etapa TO service_role;

-- Quando o último arquivo da obra sai da fila, avisa quem enviou.
CREATE OR REPLACE FUNCTION public.tg_notificar_projeto_lido()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_obra text;
  v_revisar integer;
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.obra_projeto_arquivo WHERE obra_id = NEW.obra_id AND status IN ('na_fila', 'lendo')
  ) THEN
    RETURN NEW;
  END IF;

  SELECT nome INTO v_obra FROM public.obras WHERE id = NEW.obra_id;
  SELECT count(*) INTO v_revisar
    FROM public.obra_projeto_arquivo WHERE obra_id = NEW.obra_id AND status IN ('revisar', 'falhou');

  PERFORM public.notificar(
    NEW.empresa_id,
    ARRAY(SELECT DISTINCT criado_por FROM public.obra_projeto_arquivo WHERE obra_id = NEW.obra_id),
    'projeto_lido',
    'obra',
    CASE WHEN v_revisar > 0 THEN 'medium' ELSE 'low' END,
    'Projeto lido',
    v_obra || CASE WHEN v_revisar > 0 THEN ': ' || v_revisar || ' arquivo(s) para revisar.' ELSE ': leitura concluída.' END,
    'obra',
    NEW.obra_id,
    '/obras/' || NEW.obra_id || '?tab=projeto'
  );
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.tg_notificar_projeto_lido() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER obra_projeto_arquivo_lido
  AFTER UPDATE OF status ON public.obra_projeto_arquivo
  FOR EACH ROW
  WHEN (OLD.status IN ('na_fila', 'lendo') AND NEW.status IN ('pronto', 'revisar', 'falhou'))
  EXECUTE FUNCTION public.tg_notificar_projeto_lido();
