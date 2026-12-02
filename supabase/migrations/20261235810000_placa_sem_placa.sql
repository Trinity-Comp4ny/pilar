-- Placa: "Não haverá placa" vira a situação padrão (DECISOES 2026-12-01).
-- Projeto novo não pergunta da placa no cadastro; quem vai instalar muda depois, na edição ou no mapa.
-- Quem já existe segue como está (nao_instalada continua aparecendo como pendente no mapa).

ALTER TABLE public.projetos DROP CONSTRAINT IF EXISTS projetos_placa_status_check;
ALTER TABLE public.projetos
  ADD CONSTRAINT projetos_placa_status_check
  CHECK (placa_status IN ('sem_placa', 'nao_instalada', 'instalada', 'retirada'));
ALTER TABLE public.projetos ALTER COLUMN placa_status SET DEFAULT 'sem_placa';

ALTER TABLE public.obras DROP CONSTRAINT IF EXISTS obras_placa_status_check;
ALTER TABLE public.obras
  ADD CONSTRAINT obras_placa_status_check
  CHECK (placa_status IN ('sem_placa', 'nao_instalada', 'instalada', 'retirada'));
ALTER TABLE public.obras ALTER COLUMN placa_status SET DEFAULT 'sem_placa';

COMMENT ON COLUMN public.projetos.placa_status IS 'Situação da placa: sem_placa (padrão), nao_instalada, instalada ou retirada.';
COMMENT ON COLUMN public.obras.placa_status IS 'Situação da placa: sem_placa (padrão), nao_instalada, instalada ou retirada.';
