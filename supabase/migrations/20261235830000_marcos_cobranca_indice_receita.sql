-- FK receita_id da cobrança por etapa precisa de índice (teste fk_indices_e_search_path).
CREATE INDEX IF NOT EXISTS projeto_marcos_cobranca_receita_id_idx
  ON public.projeto_marcos_cobranca (receita_id);
