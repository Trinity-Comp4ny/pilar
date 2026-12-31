-- Histórico dos Agentes: mensagem nova sobe a conversa, fixar não mexe na ordem, e só o dono mexe.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path=public,extensions;
SELECT plan(7);

SET LOCAL session_replication_role='replica';
INSERT INTO public.empresas(id,nome,owner_id,onboarding_completed) VALUES
 ('4b100000-0000-4000-8000-000000000001','Historico A',NULL,true);
INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES
 ('4b100000-0000-4000-8000-000000000011','hist-a@example.invalid','{}','authenticated','authenticated'),
 ('4b100000-0000-4000-8000-000000000012','hist-b@example.invalid','{}','authenticated','authenticated');
INSERT INTO public.profiles(id,empresa_id,first_name,last_name,email,role,onboarding_completed) VALUES
 ('4b100000-0000-4000-8000-000000000011','4b100000-0000-4000-8000-000000000001','Hist','A','hist-a@example.invalid','admin',true),
 ('4b100000-0000-4000-8000-000000000012','4b100000-0000-4000-8000-000000000001','Hist','B','hist-b@example.invalid','admin',true);
INSERT INTO public.chat_sessions(id,empresa_id,user_id,titulo,ultima_mensagem_em) VALUES
 ('4b100000-0000-4000-8000-000000000021','4b100000-0000-4000-8000-000000000001','4b100000-0000-4000-8000-000000000011','Conversa de A','2026-01-01');
SET LOCAL session_replication_role='origin';

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"4b100000-0000-4000-8000-000000000011","role":"authenticated"}',true);

INSERT INTO public.chat_messages(session_id,role,content,created_at)
 VALUES ('4b100000-0000-4000-8000-000000000021','user','oi','2026-02-01');
SELECT is((SELECT ultima_mensagem_em FROM public.chat_sessions WHERE id='4b100000-0000-4000-8000-000000000021'),
 '2026-02-01'::timestamptz,'mensagem nova atualiza a data da conversa');

UPDATE public.chat_sessions SET fixada_em=now(),titulo='Outro nome' WHERE id='4b100000-0000-4000-8000-000000000021';
SELECT isnt((SELECT fixada_em FROM public.chat_sessions WHERE id='4b100000-0000-4000-8000-000000000021'),NULL,'o dono fixa');
SELECT is((SELECT ultima_mensagem_em FROM public.chat_sessions WHERE id='4b100000-0000-4000-8000-000000000021'),
 '2026-02-01'::timestamptz,'renomear e fixar não mudam a ordem');

SELECT set_config('request.jwt.claims','{"sub":"4b100000-0000-4000-8000-000000000012","role":"authenticated"}',true);
SELECT is((SELECT count(*)::int FROM public.chat_sessions WHERE id='4b100000-0000-4000-8000-000000000021'),0,'colega não vê a conversa');
UPDATE public.chat_sessions SET titulo='invadida' WHERE id='4b100000-0000-4000-8000-000000000021';
DELETE FROM public.chat_sessions WHERE id='4b100000-0000-4000-8000-000000000021';

SELECT set_config('request.jwt.claims','{"sub":"4b100000-0000-4000-8000-000000000011","role":"authenticated"}',true);
SELECT is((SELECT titulo FROM public.chat_sessions WHERE id='4b100000-0000-4000-8000-000000000021'),'Outro nome','colega não renomeia nem apaga');
DELETE FROM public.chat_sessions WHERE id='4b100000-0000-4000-8000-000000000021';
SELECT is((SELECT count(*)::int FROM public.chat_sessions WHERE id='4b100000-0000-4000-8000-000000000021'),0,'o dono apaga');
SELECT is((SELECT count(*)::int FROM public.chat_messages WHERE session_id='4b100000-0000-4000-8000-000000000021'),0,'e as mensagens vão junto');

SELECT * FROM finish();
ROLLBACK;
