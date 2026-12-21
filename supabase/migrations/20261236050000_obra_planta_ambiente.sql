-- SPEC 174: nome que a pessoa deu a um ambiente da planta lida. O planta.json é reescrito a cada leitura;
-- o nome mora aqui e a tela reencontra o ambiente pelo pavimento, nome lido e posição.

CREATE TABLE public.obra_planta_ambiente (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL DEFAULT public.get_user_empresa_id() REFERENCES public.empresas(id) ON DELETE CASCADE,
  obra_id uuid NOT NULL REFERENCES public.obras(id) ON DELETE CASCADE,
  pavimento text NOT NULL CHECK (length(pavimento) BETWEEN 1 AND 120),
  nome_lido text NOT NULL CHECK (length(nome_lido) BETWEEN 1 AND 160),
  -- posição do ambiente na planta, em metros
  x numeric(12, 2) NOT NULL,
  y numeric(12, 2) NOT NULL,
  nome text NOT NULL CHECK (length(btrim(nome)) BETWEEN 1 AND 80),
  atualizado_por uuid DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX obra_planta_ambiente_obra ON public.obra_planta_ambiente (obra_id);
CREATE INDEX obra_planta_ambiente_empresa ON public.obra_planta_ambiente (empresa_id);
CREATE INDEX obra_planta_ambiente_atualizado_por ON public.obra_planta_ambiente (atualizado_por);

ALTER TABLE public.obra_planta_ambiente ENABLE ROW LEVEL SECURITY;

CREATE POLICY obra_planta_ambiente_select ON public.obra_planta_ambiente
  FOR SELECT TO authenticated USING (empresa_id = (SELECT public.get_user_empresa_id()));

CREATE POLICY obra_planta_ambiente_insert ON public.obra_planta_ambiente
  FOR INSERT TO authenticated WITH CHECK (
    empresa_id = (SELECT public.get_user_empresa_id())
    AND EXISTS (SELECT 1 FROM public.obras o WHERE o.id = obra_id AND o.empresa_id = (SELECT public.get_user_empresa_id()))
  );

CREATE POLICY obra_planta_ambiente_update ON public.obra_planta_ambiente
  FOR UPDATE TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()))
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id()));

CREATE POLICY obra_planta_ambiente_delete ON public.obra_planta_ambiente
  FOR DELETE TO authenticated USING (empresa_id = (SELECT public.get_user_empresa_id()));

REVOKE ALL ON public.obra_planta_ambiente FROM public, anon, authenticated;
GRANT SELECT, DELETE ON public.obra_planta_ambiente TO authenticated;
GRANT INSERT (obra_id, pavimento, nome_lido, x, y, nome) ON public.obra_planta_ambiente TO authenticated;
GRANT UPDATE (nome) ON public.obra_planta_ambiente TO authenticated;
GRANT ALL ON public.obra_planta_ambiente TO service_role;
