import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { FornecedorFormDialog } from "@/pages/fornecedores/FornecedorFormDialog";
import { CATEGORIAS_SUGERIDAS, juntarCategorias, type FormState } from "@/pages/fornecedores/formulario";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  inicial: Partial<FormState>;
  onCriado: (id?: string) => void;
};

/** Formulário de fornecedor da tela, com as categorias que a empresa já usa. */
export function FormularioFornecedor({ open, onOpenChange, inicial, onCriado }: Props) {
  const { data: usadas = [] } = useQuery({
    queryKey: ["fornecedores", "categorias-usadas"],
    queryFn: async () => {
      const [catalogo, fornecedores] = await Promise.all([
        supabase.from("fornecedor_categorias").select("nome"),
        supabase.from("fornecedores").select("categorias"),
      ]);
      return [
        ...(catalogo.data ?? []).map((c) => c.nome),
        ...(fornecedores.data ?? []).flatMap((f) => (f.categorias as string[] | null) ?? []),
      ];
    },
  });
  return (
    <FornecedorFormDialog
      open={open}
      onOpenChange={onOpenChange}
      fornecedor={null}
      categoriasConhecidas={juntarCategorias([...CATEGORIAS_SUGERIDAS, ...usadas])}
      inicial={inicial}
      onSalvo={onCriado}
    />
  );
}
