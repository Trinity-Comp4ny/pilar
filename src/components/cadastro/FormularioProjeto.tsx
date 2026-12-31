import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useClientes } from "@/hooks/useClientes";
import { useFluxosDisciplinas } from "@/hooks/useFluxosDisciplinas";
import { useTemplates } from "@/hooks/useTemplates";
import { supabase } from "@/integrations/supabase/client";
import { ProjetoFormDialog } from "@/pages/projetos/components/ProjetoFormDialog";
import type { ProjetoInicial } from "@/pages/projetos/components/useProjetoForm";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  inicial: ProjetoInicial;
  onCriado: (id?: string) => void;
};

/** Formulário de projeto da tela, com as listas de que ele precisa. */
export function FormularioProjeto({ open, onOpenChange, inicial, onCriado }: Props) {
  const { clientes } = useClientes();
  const { user, profile } = useAuth();
  const { data: listas } = useQuery({
    queryKey: ["formulario-projeto-listas"],
    queryFn: async () => {
      const [disciplinas, pessoas] = await Promise.all([
        supabase.from("disciplinas").select("id, nome").order("nome"),
        supabase.from("pessoas").select("id, nome").is("deleted_at", null).order("nome"),
      ]);
      if (disciplinas.error) throw disciplinas.error;
      if (pessoas.error) throw pessoas.error;
      return { disciplinas: disciplinas.data ?? [], pessoas: pessoas.data ?? [] };
    },
  });
  const { data: templatesData = [] } = useTemplates();
  const { data: fluxosData = [] } = useFluxosDisciplinas();
  const currentUser = useMemo(
    () =>
      profile
        ? {
            name: [profile.first_name, profile.last_name].filter(Boolean).join(" ") || "Usuário",
            email: user?.email ?? "",
          }
        : null,
    [profile, user]
  );

  return (
    <ProjetoFormDialog
      open={open}
      onOpenChange={onOpenChange}
      editProjeto={null}
      clientes={clientes}
      pessoas={listas?.pessoas ?? []}
      disciplinas={listas?.disciplinas ?? []}
      templatesData={templatesData}
      fluxosData={fluxosData}
      currentUser={currentUser}
      inicial={inicial}
      onSaved={onCriado}
    />
  );
}
