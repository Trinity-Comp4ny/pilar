import { useState, useEffect, useMemo } from "react";
import { avisarExclusao } from "@/lib/avisarExclusao";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useCargaDaEquipe } from "./hooks/useCargaDaEquipe";
import { maisApertada, textoAtrasadas, textoSemana } from "./lib/cargaDaEquipe";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { getSafeErrorMessage } from "@/lib/safeError";
import { PilarPage } from "@/components/PilarPage";
import { supabase } from "@/integrations/supabase/client";
import { useFeatureAccess } from "@/hooks/useFeatureAccess";
import { useAbrirCriacaoPelaUrl } from "@/hooks/useAbrirCriacaoPelaUrl";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { usePageTitle } from "@/hooks/usePageTitle";
import type { Pessoa } from "./types";
import { PessoaFormDialog } from "./components/PessoaFormDialog";
import { PessoaDetailDialog } from "./components/PessoaDetailDialog";
import { PessoaTable } from "./components/PessoaTable";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PESSOAS_EMPRESA_QUERY_KEY } from "@/hooks/tarefas/useTarefas";
import { useAuth } from "@/contexts/AuthContext";
import { CONTAINER_TELA_DADOS } from "@/lib/shellLayout";

export default function Pessoas() {
  usePageTitle("Equipe");
  const { canEdit: isAdmin } = useFeatureAccess("pessoas");
  // Convidar para a Pilar é de admin (create_convite); editar a Equipe pode ser delegado.
  const { profile } = useAuth();
  const podeConvidar = ["admin", "owner", "ultra_admin"].includes(String(profile?.role ?? ""));
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const {
    data: pessoas = [],
    isLoading,
    error: fetchError,
  } = useQuery({
    queryKey: ["pessoas"],
    queryFn: async () => {
      // Lê da view pessoas_safe: campos sensíveis (salário, contas, PIX, CPF
      // completo) vêm mascarados no banco para quem não tem can_view_folha().
      // Nunca confiar em ocultar no cliente. Escritas continuam na tabela.
      const { data, error } = await supabase
        .from("pessoas_safe" as never)
        .select("*")
        .is("deleted_at", null)
        .order("nome");
      if (error) throw error;
      return (data || []) as unknown as Pessoa[];
    },
  });

  useEffect(() => {
    if (fetchError) {
      toast.error("Erro ao carregar equipe", {
        description: getSafeErrorMessage(fetchError, "Tente recarregar a página."),
      });
    }
  }, [fetchError]);

  const { data: cargas } = useCargaDaEquipe();
  const apertada = useMemo(() => {
    const visiveis = new Map([...(cargas ?? [])].filter(([id]) => pessoas.some((p) => p.id === id)));
    const m = maisApertada(visiveis);
    return m && { ...m, nome: pessoas.find((p) => p.id === m.pessoaId)?.nome.split(" ")[0] };
  }, [cargas, pessoas]);

  const [isFormDialogOpen, setIsFormDialogOpen] = useState(false);
  const [editingPessoa, setEditingPessoa] = useState<Pessoa | null>(null);
  const [selectedPessoa, setSelectedPessoa] = useState<Pessoa | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [pessoaToDelete, setPessoaToDelete] = useState<{ id: string; nome: string } | null>(null);

  const handleNewPessoa = () => {
    setEditingPessoa(null);
    setIsFormDialogOpen(true);
  };

  // "Novo membro de equipe" da busca rápida (⌘K) chega com ?new=1. Mesmo gate do botão.
  useAbrirCriacaoPelaUrl(isAdmin, handleNewPessoa);

  const handleEditClick = (pessoa: Pessoa, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingPessoa(pessoa);
    setIsDetailOpen(false);
    setIsFormDialogOpen(true);
  };

  const handleRowClick = (pessoa: Pessoa) => {
    setSelectedPessoa(pessoa);
    setIsDetailOpen(true);
  };

  const handleDeleteClick = (id: string) => {
    const pessoa = pessoas.find((p) => p.id === id);
    setPessoaToDelete({ id, nome: pessoa?.nome ?? "Pessoa" });
    setConfirmDeleteOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!pessoaToDelete) return;

    const { error } = await supabase
      .from("pessoas")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", pessoaToDelete.id);
    if (!error) {
      const reler = () => {
        queryClient.invalidateQueries({ queryKey: ["pessoas"] });
        queryClient.invalidateQueries({ queryKey: PESSOAS_EMPRESA_QUERY_KEY });
      };
      avisarExclusao("Pessoa excluída", "pessoas", pessoaToDelete.id, reler);
      setIsDetailOpen(false);
      reler();
    } else {
      toast.error("Não foi possível excluir a pessoa. Tente novamente.");
    }
    setConfirmDeleteOpen(false);
    setPessoaToDelete(null);
  };

  return (
    <PilarPage
      className="md:overflow-y-hidden"
      containerClassName={CONTAINER_TELA_DADOS}
      density="compact"
      title="Equipe"
      primaryAction={
        isAdmin
          ? { label: "Nova pessoa", onClick: handleNewPessoa, icon: Plus, dataTour: "onb-nova-pessoa" }
          : undefined
      }
    >
      <PessoaTable
        pessoas={pessoas}
        isLoading={isLoading}
        isAdmin={isAdmin}
        cargas={cargas}
        onRowClick={handleRowClick}
        onEditClick={handleEditClick}
        onDeleteClick={handleDeleteClick}
      />

      {apertada && (
        <div className="mt-3 flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3">
          <p className="text-[13px] text-ink-soft">
            {apertada.nome} tem {textoAtrasadas(apertada.carga.atrasadas)} e {textoSemana(apertada.carga.semana)} até
            domingo. Vale redistribuir?
          </p>
          <Button variant="outline" size="sm" onClick={() => navigate(`/projetos/disciplinas?p=${apertada.pessoaId}`)}>
            Ver disciplinas
          </Button>
        </div>
      )}

      <PessoaDetailDialog
        open={isDetailOpen}
        onOpenChange={setIsDetailOpen}
        pessoa={selectedPessoa}
        isAdmin={isAdmin}
        onEdit={handleEditClick}
        onDelete={handleDeleteClick}
        onAcessoAlterado={() => {
          queryClient.invalidateQueries({ queryKey: ["pessoas"] });
          queryClient.invalidateQueries({ queryKey: PESSOAS_EMPRESA_QUERY_KEY });
        }}
      />

      <PessoaFormDialog
        open={isFormDialogOpen}
        onOpenChange={setIsFormDialogOpen}
        editPessoa={editingPessoa}
        podeConvidar={podeConvidar}
        onSaved={() => {
          queryClient.invalidateQueries({ queryKey: ["pessoas"] });
          queryClient.invalidateQueries({ queryKey: PESSOAS_EMPRESA_QUERY_KEY });
        }}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        onConfirm={handleDeleteConfirm}
        title="Excluir pessoa"
        itemName={pessoaToDelete?.nome}
        description="Esta ação não pode ser desfeita."
        confirmText="Excluir"
        cancelText="Cancelar"
      />
    </PilarPage>
  );
}
