-- SPEC 199: anexos do lançamento. Só quem vê o Financeiro da própria empresa lê, anexa e apaga.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = public, extensions;
SELECT plan(19);
INSERT INTO empresas(id, nome, onboarding_completed, features, nivel_override, nivel_override_motivo) VALUES
  ('19800000-0000-0000-0000-000000000001', 'Escritório A', true, '{"financeiro":true}', 'ouro', 'fixture_pre_existente'),
  ('19800000-0000-0000-0000-000000000002', 'Escritório B', true, '{"financeiro":true}', 'ouro', 'fixture_pre_existente');
SET LOCAL session_replication_role = 'replica';
INSERT INTO auth.users(id, email, aud, role) VALUES
  ('19800000-0000-0000-0000-0000000000a1', 'admin198@teste.com', 'authenticated', 'authenticated'),
  ('19800000-0000-0000-0000-0000000000a2', 'outra198@teste.com', 'authenticated', 'authenticated'),
  ('19800000-0000-0000-0000-0000000000a3', 'func198@teste.com', 'authenticated', 'authenticated');
SET LOCAL session_replication_role = 'origin';
INSERT INTO profiles(id, empresa_id, first_name, last_name, email, role, onboarding_completed) VALUES
  ('19800000-0000-0000-0000-0000000000a1', '19800000-0000-0000-0000-000000000001', 'A', 'A', 'admin198@teste.com', 'admin', true),
  ('19800000-0000-0000-0000-0000000000a2', '19800000-0000-0000-0000-000000000002', 'B', 'B', 'outra198@teste.com', 'admin', true),
  ('19800000-0000-0000-0000-0000000000a3', '19800000-0000-0000-0000-000000000001', 'C', 'C', 'func198@teste.com', 'user', true);
INSERT INTO despesas(id, empresa_id, descricao, valor, data_vencimento, status, nota_fiscal) VALUES
  ('19800000-0000-0000-0000-0000000000d1', '19800000-0000-0000-0000-000000000001', 'Papelaria', 1250.90, '2027-01-10', 'Pendente', '88213'),
  ('19800000-0000-0000-0000-0000000000d9', '19800000-0000-0000-0000-000000000002', 'Da outra empresa', 10, '2027-01-10', 'Pendente', NULL);
INSERT INTO despesas(id, empresa_id, descricao, valor, data_vencimento, status, grupo_parcela, parcela_numero, parcela_total) VALUES
  ('19800000-0000-0000-0000-0000000000d2', '19800000-0000-0000-0000-000000000001', 'Notebook (1/2)', 100, '2027-01-11', 'Pendente', '19800000-0000-0000-0000-0000000000e1', 1, 2),
  ('19800000-0000-0000-0000-0000000000d3', '19800000-0000-0000-0000-000000000001', 'Notebook (2/2)', 100, '2027-02-11', 'Pendente', '19800000-0000-0000-0000-0000000000e1', 2, 2);

SELECT set_config('request.jwt.claims', '{"sub":"19800000-0000-0000-0000-0000000000a1","role":"authenticated","aal":"aal2"}', true);
SET LOCAL role authenticated;
SELECT lives_ok($$INSERT INTO lancamento_anexos(tipo_lancamento, lancamento_id, tipo, nome, caminho, tamanho_bytes, mime) VALUES
  ('despesa', '19800000-0000-0000-0000-0000000000d1', 'comprovante', 'pix.pdf',
   '19800000-0000-0000-0000-000000000001/19800000-0000-0000-0000-0000000000d1/19800000-0000-0000-0000-0000000000f1.pdf', 1000, 'application/pdf')$$,
  'admin anexa no próprio lançamento');
SELECT is((SELECT empresa_id FROM lancamento_anexos LIMIT 1), '19800000-0000-0000-0000-000000000001'::uuid, 'a empresa vem do servidor');
SELECT throws_ok($$INSERT INTO lancamento_anexos(tipo_lancamento, lancamento_id, nome, caminho, tamanho_bytes, mime) VALUES
  ('despesa', '19800000-0000-0000-0000-0000000000d9', 'x.pdf',
   '19800000-0000-0000-0000-000000000001/19800000-0000-0000-0000-0000000000d9/19800000-0000-0000-0000-0000000000f2.pdf', 10, 'application/pdf')$$,
  '42501', NULL, 'não anexa em lançamento de outra empresa');
SELECT throws_ok($$INSERT INTO lancamento_anexos(tipo_lancamento, lancamento_id, nome, caminho, tamanho_bytes, mime) VALUES
  ('despesa', '19800000-0000-0000-0000-0000000000d1', 'x.pdf',
   '19800000-0000-0000-0000-000000000002/19800000-0000-0000-0000-0000000000d1/19800000-0000-0000-0000-0000000000f3.pdf', 10, 'application/pdf')$$,
  '23514', NULL, 'o caminho é sempre da empresa e do lançamento');
SELECT throws_ok($$INSERT INTO lancamento_anexos(tipo_lancamento, lancamento_id, nome, caminho, tamanho_bytes, mime) VALUES
  ('despesa', '19800000-0000-0000-0000-0000000000d1', 'x.pdf',
   '19800000-0000-0000-0000-000000000001/19800000-0000-0000-0000-0000000000d1/19800000-0000-0000-0000-0000000000f4.pdf', 10485761, 'application/pdf')$$,
  '23514', NULL, 'acima de 10 MB é recusado');
SELECT lives_ok($$INSERT INTO lancamento_anexos(tipo_lancamento, lancamento_id, grupo_parcela, tipo, nome, caminho, tamanho_bytes, mime) VALUES
  ('despesa', '19800000-0000-0000-0000-0000000000d2', '19800000-0000-0000-0000-0000000000e1', 'nota_fiscal', 'nota.jpg',
   '19800000-0000-0000-0000-000000000001/19800000-0000-0000-0000-0000000000d2/19800000-0000-0000-0000-0000000000f5.jpg', 1000, 'image/jpeg')$$,
  'a nota vale para o grupo de parcelas');
SELECT is((SELECT count(*)::int FROM get_lancamentos_pagina(p_anexo => 'com')), 3, 'com anexo: o avulso e as duas parcelas');
SELECT is((SELECT count(*)::int FROM get_lancamentos_pagina(p_anexo => 'sem')), 0, 'sem anexo: nenhum');
SELECT is((get_lancamentos_resumo(p_anexo => 'com') ->> 'total_count')::int, 3, 'os totais usam o mesmo filtro da lista');
SELECT is((SELECT count(*)::int FROM get_lancamentos_com_anexo(ARRAY['19800000-0000-0000-0000-0000000000d1','19800000-0000-0000-0000-0000000000d3']::uuid[], ARRAY['19800000-0000-0000-0000-0000000000e1']::uuid[])), 2, 'clipe da lista: por lançamento e por grupo');
SELECT is((SELECT count(*)::int FROM get_lancamentos_pagina(p_search => '88213')), 1, 'busca pelo número da nota');
SELECT is((SELECT count(*)::int FROM get_lancamentos_pagina(p_search => '1.250,9')), 1, 'busca pelo valor como se escreve');
SELECT is((get_lancamentos_resumo(p_search => '1250') ->> 'total_count')::int, 1, 'totais acham o mesmo valor');
SELECT ok(pode_acessar_lancamento_anexo('19800000-0000-0000-0000-000000000001/19800000-0000-0000-0000-0000000000d1/19800000-0000-0000-0000-0000000000f1.pdf', true), 'arquivo da própria empresa');
SELECT ok(NOT pode_acessar_lancamento_anexo('19800000-0000-0000-0000-000000000002/19800000-0000-0000-0000-0000000000d9/19800000-0000-0000-0000-0000000000f1.pdf'), 'arquivo de outra empresa não');
RESET role;

SELECT set_config('request.jwt.claims', '{"sub":"19800000-0000-0000-0000-0000000000a2","role":"authenticated","aal":"aal2"}', true);
SET LOCAL role authenticated;
SELECT is((SELECT count(*)::int FROM lancamento_anexos), 0, 'outra empresa não vê os anexos');
RESET role;
SELECT set_config('request.jwt.claims', '{"sub":"19800000-0000-0000-0000-0000000000a3","role":"authenticated","aal":"aal2"}', true);
SET LOCAL role authenticated;
SELECT is((SELECT count(*)::int FROM lancamento_anexos), 0, 'funcionário sem o Financeiro não vê os anexos');
SELECT ok(NOT pode_acessar_lancamento_anexo('19800000-0000-0000-0000-000000000001/19800000-0000-0000-0000-0000000000d1/19800000-0000-0000-0000-0000000000f1.pdf'), 'nem abre o arquivo');
RESET role;
SELECT set_config('request.jwt.claims', '{"sub":"19800000-0000-0000-0000-0000000000a1","role":"authenticated","aal":"aal2"}', true);
SET LOCAL role authenticated;
UPDATE lancamento_anexos SET tipo = 'boleto' WHERE nome = 'pix.pdf';
SELECT is((SELECT tipo FROM lancamento_anexos WHERE nome = 'pix.pdf'), 'boleto', 'dá para trocar o tipo depois');
RESET role;
SELECT * FROM finish();
ROLLBACK;
