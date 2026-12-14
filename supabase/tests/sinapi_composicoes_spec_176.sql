-- SPEC 176 (F1): base de composições do SINAPI. Empresa lê e busca; só o ultra admin escreve.
BEGIN;
SELECT plan(6);

INSERT INTO public.sinapi_composicoes (codigo, regime, mes_base, grupo, descricao, unidade, custos, fonte)
VALUES
  (900001, 'onerado', '2026-10-01', 'Estruturas', 'CONCRETAGEM DE MURO DE ARRIMO, FCK 25 MPA', 'M3', '{"SP": 700.5}', 'teste'),
  (900002, 'onerado', '2026-10-01', 'Estruturas', 'ARMAÇÃO DE MURO COM AÇO CA-50', 'KG', '{"RJ": 14}', 'teste');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000175","role":"authenticated"}', true);

SELECT is(
  (SELECT valor FROM public.buscar_composicoes_sinapi('muro arrimo', 'SP', 'onerado') WHERE codigo = 900001),
  700.5, 'busca por palavras devolve o custo da UF');
SELECT is(
  (SELECT count(*)::int FROM public.buscar_composicoes_sinapi('armacao aco', 'SP', 'onerado') WHERE codigo = 900002 AND valor IS NULL),
  1, 'busca ignora acento e UF sem custo vem nula');
SELECT is(
  (SELECT codigo FROM public.buscar_composicoes_sinapi('900002', 'RJ', 'onerado') LIMIT 1),
  900002, 'busca por código');
SELECT is(
  (SELECT count(*)::int FROM public.buscar_composicoes_sinapi('%', 'SP', 'onerado') WHERE codigo >= 900000),
  0, 'curinga digitado é texto, não casa tudo');
SELECT throws_ok(
  $$INSERT INTO public.sinapi_composicoes (codigo, regime, mes_base, grupo, descricao, unidade, custos, fonte)
    VALUES (900003, 'onerado', '2026-10-01', 'x', 'x', 'UN', '{}', 'x')$$,
  '42501', NULL, 'usuário comum não escreve');
SELECT ok(
  NOT has_function_privilege('anon', 'public.buscar_composicoes_sinapi(text, text, text, integer)', 'EXECUTE'),
  'anon não executa a busca');

SELECT * FROM finish();
ROLLBACK;
