import { useAuth } from "@/contexts/AuthContext";
import { PessoaFormDialog } from "@/pages/pessoas/components/PessoaFormDialog";
import type { PessoaFormData } from "@/schemas/pessoaSchema";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  inicial: Partial<PessoaFormData>;
  onCriado: (id?: string) => void;
};

/** Formulário de pessoa da tela, com a mesma regra de quem pode convidar. */
export function FormularioPessoa({ open, onOpenChange, inicial, onCriado }: Props) {
  const { profile } = useAuth();
  return (
    <PessoaFormDialog
      open={open}
      onOpenChange={onOpenChange}
      editPessoa={null}
      podeConvidar={["admin", "owner", "ultra_admin"].includes(String(profile?.role ?? ""))}
      inicial={inicial}
      onSaved={onCriado}
    />
  );
}
