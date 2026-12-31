import { supabase } from "@/integrations/supabase/client";
import { emPaginas } from "@/lib/emPaginas";

/** Todos os nomes: lista cortada deixaria entrar projeto repetido. */
export async function nomesDosProjetos(): Promise<string[]> {
  const linhas = await emPaginas((de, ate) =>
    supabase.from("projetos").select("nome").is("deleted_at", null).order("id").range(de, ate)
  );
  return linhas.map((p) => p.nome);
}
