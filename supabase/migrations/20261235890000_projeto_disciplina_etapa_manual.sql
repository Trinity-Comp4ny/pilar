-- SPEC 175, fase 2: a etapa da disciplina pode ser ajustada no projeto. A marca impede que a
-- atualização a partir do fluxo padrão desfaça o ajuste.
ALTER TABLE public.projeto_disciplinas
  ADD COLUMN IF NOT EXISTS etapa_manual boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.projeto_disciplinas.etapa_manual IS
  'Etapa escolhida à mão no projeto: a atualização pelo fluxo não a muda.';

NOTIFY pgrst, 'reload schema';
