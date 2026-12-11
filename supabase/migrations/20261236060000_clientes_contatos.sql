-- Pessoas de contato do cliente (ex.: o diretor de obras de uma construtora).
-- Mesmo formato de contas_bancarias e chaves_pix: lista em jsonb na própria linha do
-- cliente, então a RLS e as colunas protegidas de clientes continuam valendo sem
-- tabela nova. Cada item: { id, nome, cargo, email, telefone }.
ALTER TABLE public.clientes
  ADD COLUMN IF NOT EXISTS contatos jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.clientes.contatos IS
  'Pessoas de contato do cliente: [{id, nome, cargo, email, telefone}]. O contato do cadastro (email/contato) segue nas colunas próprias.';
