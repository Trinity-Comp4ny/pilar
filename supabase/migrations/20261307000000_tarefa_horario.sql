-- Horário opcional da tarefa no dia do prazo. Sem hora_inicio a tarefa continua sendo de dia
-- inteiro na Agenda; com ela, vira um bloco na grade da semana. RLS inalterada.
ALTER TABLE public.tarefas
  ADD COLUMN IF NOT EXISTS hora_inicio time,
  ADD COLUMN IF NOT EXISTS hora_fim time;

ALTER TABLE public.tarefas
  ADD CONSTRAINT tarefa_horario_coerente
  CHECK (hora_fim IS NULL OR (hora_inicio IS NOT NULL AND hora_fim > hora_inicio));
