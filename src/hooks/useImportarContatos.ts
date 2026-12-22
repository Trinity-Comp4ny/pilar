import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { emPaginas } from "@/lib/emPaginas";
import type { ContatoImportado, TipoContato } from "@/lib/importarContatos";

/** Todos os já cadastrados: lista cortada deixaria entrar repetido. */
export async function lerExistentes(tipo: TipoContato): Promise<{ nome: string; documento: string | null }[]> {
  if (tipo === "clientes") {
    const linhas = await emPaginas((de, ate) =>
      supabase.from("clientes").select("nome, cpf_cnpj").order("id").range(de, ate)
    );
    return linhas.map((c) => ({ nome: c.nome, documento: c.cpf_cnpj }));
  }
  const linhas = await emPaginas((de, ate) =>
    supabase.from("fornecedores").select("nome, cnpj").order("id").range(de, ate)
  );
  return linhas.map((f) => ({ nome: f.nome, documento: f.cnpj }));
}

/** Grava tudo num insert só: ou entra a planilha inteira, ou não entra nada. */
export function useImportarContatos(tipo: TipoContato) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (contatos: ContatoImportado[]) => {
      const { data: empresa_id, error: semEmpresa } = await supabase.rpc("get_user_empresa_id");
      if (semEmpresa) throw semEmpresa;
      if (!empresa_id) throw new Error("Usuário não associado a uma empresa");
      const { error } =
        tipo === "clientes"
          ? await supabase.from("clientes").insert(
              contatos.map((c) => ({
                empresa_id,
                nome: c.nome,
                cpf_cnpj: c.documento,
                tipo_pessoa: c.documento ? (c.documento.length === 14 ? "PJ" : "PF") : null,
                contato: c.telefone,
                email: c.email,
                endereco: c.endereco,
              }))
            )
          : await supabase.from("fornecedores").insert(
              contatos.map((c) => ({
                empresa_id,
                nome: c.nome,
                cnpj: c.documento,
                telefone: c.telefone,
                email: c.email,
                categorias: c.categorias,
              }))
            );
      if (error?.code === "23505") {
        throw new Error("Um documento da planilha já pertence a um cadastro, talvez excluído. Nada foi importado.");
      }
      if (error) throw error;
      return contatos.length;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: [tipo] }),
  });
}
