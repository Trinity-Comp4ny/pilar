-- SPEC 175 (fase 2): qual versão do fluxo o projeto já conferiu (copia fluxos_disciplinas.updated_at).
-- Vazio ou mais antigo que o fluxo = o projeto mostra o aviso, se houver diferença.
ALTER TABLE public.projetos ADD COLUMN IF NOT EXISTS fluxo_visto_em timestamptz;

COMMENT ON COLUMN public.projetos.fluxo_visto_em IS
  'updated_at do fluxo na última vez em que o projeto aplicou ou dispensou a mudança.';

NOTIFY pgrst, 'reload schema';
