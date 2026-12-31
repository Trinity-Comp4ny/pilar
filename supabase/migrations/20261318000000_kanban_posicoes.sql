-- Ordem manual dos cards nos quadros Kanban (SPEC 122). Uma tabela para os quatro
-- quadros: a posição é da coluna, não do registro, então arrastar não toca em
-- tarefas, projetos, leads nem obras (sem disparar gatilho nem updated_at deles).

CREATE TABLE IF NOT EXISTS public.kanban_posicoes (
  empresa_id uuid NOT NULL DEFAULT public.get_user_empresa_id() REFERENCES public.empresas(id) ON DELETE CASCADE,
  quadro     text NOT NULL CHECK (quadro IN ('tarefas', 'projetos', 'leads', 'obras')),
  -- Id da etapa ou o status que dá nome à coluna.
  coluna     text NOT NULL CHECK (char_length(coluna) <= 64),
  -- Id do card como o quadro o conhece (ex.: 'tarefa:<uuid>').
  item_id    text NOT NULL CHECK (char_length(item_id) <= 64),
  posicao    double precision NOT NULL,
  PRIMARY KEY (empresa_id, quadro, coluna, item_id)
);

ALTER TABLE public.kanban_posicoes ENABLE ROW LEVEL SECURITY;

-- A ordem é da empresa, como as colunas (mesma regra de projeto_etapas).
DROP POLICY IF EXISTS kanban_posicoes_all ON public.kanban_posicoes;
CREATE POLICY kanban_posicoes_all ON public.kanban_posicoes
  FOR ALL TO authenticated
  USING (empresa_id = (SELECT public.get_user_empresa_id()))
  WITH CHECK (empresa_id = (SELECT public.get_user_empresa_id()));

REVOKE ALL ON public.kanban_posicoes FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.kanban_posicoes TO authenticated;
