import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { supabase } from "@/integrations/supabase/client";
import { NOME_DO_EXEMPLO } from "@/lib/onboarding/exemplo";
import { getSafeErrorMessage } from "@/lib/safeError";

/** No topo do projeto que o onboarding criou (SPEC 198). Quem renomeia está usando de verdade: o aviso some. */
export function AvisoProjetoDeExemplo({ id, nome, canEdit }: { id: string; nome: string; canEdit: boolean }) {
  return nome === NOME_DO_EXEMPLO ? <Aviso id={id} canEdit={canEdit} /> : null;
}

function Aviso({ id, canEdit }: { id: string; canEdit: boolean }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirmando, setConfirmando] = useState(false);

  const { data: exemplo } = useQuery({
    queryKey: ["projeto-exemplo", id],
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await supabase.from("projetos").select("exemplo").eq("id", id).maybeSingle();
      if (error) throw error;
      return data?.exemplo ?? false;
    },
  });

  const excluir = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("rpc_excluir_projeto", { p_id: id });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Projeto de exemplo excluído");
      void queryClient.invalidateQueries({ queryKey: ["projetos"] });
      navigate("/projetos", { replace: true });
    },
    onError: (e) =>
      toast.error("Não foi possível excluir o exemplo", {
        description: getSafeErrorMessage(e, "Tente novamente em instantes."),
      }),
  });

  if (!exemplo) return null;

  return (
    <>
      <div
        role="status"
        className="flex flex-col gap-3 rounded-lg border bg-muted px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <p className="font-semibold text-foreground">Este é um projeto de exemplo</p>
          <p className="text-muted-foreground">
            Mexa à vontade. Ele não gera aviso de atraso nem conta no limite do seu plano.
          </p>
        </div>
        {canEdit && (
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => setConfirmando(true)}>
            Excluir exemplo
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={confirmando}
        onOpenChange={setConfirmando}
        onConfirm={() => excluir.mutate()}
        title="Excluir projeto de exemplo"
        description="As disciplinas e tarefas dele saem junto. Seus fluxos e projetos continuam como estão."
        confirmText="Excluir"
      />
    </>
  );
}
