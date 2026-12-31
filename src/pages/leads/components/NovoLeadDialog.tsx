import { useState } from "react";
import { toast } from "sonner";
import { DesbloqueioNivel } from "@/components/trial/DesbloqueioNivel";
import { useCreateLead, useLeadMembers, useLeads } from "@/hooks/useLeads";
import { useNivelConfianca } from "@/hooks/useNivelConfianca";
import { analytics } from "@/lib/analytics";
import { parseCapacidadeError, type CapacidadeErro } from "@/lib/capacidade";
import { parseCurrencyString } from "@/lib/currencyUtils";
import { EMPTY_LEAD_FORM, LeadFormDialog, type LeadFormData } from "./LeadFormDialog";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Lead que já nasce preenchido (vem do chat dos agentes). */
  inicial?: Partial<LeadFormData>;
  onCriado?: (id: string) => void;
  /** Coluna do funil em que o lead nasce (botão no pé da coluna). */
  etapaId?: string;
};

/** Cadastro de lead: o mesmo na tela de Leads e no chat. */
export function NovoLeadDialog({ open, onOpenChange, inicial, onCriado, etapaId }: Props) {
  const [formData, setFormData] = useState<LeadFormData>({ ...EMPTY_LEAD_FORM, ...inicial });
  const [capacidade, setCapacidade] = useState<CapacidadeErro | null>(null);
  const { data: leads = [] } = useLeads();
  const { data: members = [] } = useLeadMembers();
  const { isAdmin } = useNivelConfianca();
  const createLead = useCreateLead();

  const salvar = () => {
    if (formData.email) {
      const emailLower = formData.email.toLowerCase();
      if (leads.some((l) => (l.email ?? "").toLowerCase() === emailLower)) {
        toast.error("Email duplicado", { description: "Já existe um lead com este email." });
        return;
      }
    }
    createLead.mutate(
      {
        nome: formData.nome,
        etapa_id: etapaId,
        sobrenome: formData.sobrenome || undefined,
        email: formData.email,
        contato: formData.contato,
        origem: formData.origem,
        valor_estimado: formData.valor_estimado ? parseCurrencyString(formData.valor_estimado) : undefined,
        empresa_lead: formData.empresa_lead || undefined,
        cnpj: formData.cnpj || undefined,
        previsao_fechamento: formData.previsao_fechamento || undefined,
        responsavel_id: formData.responsavel_id || undefined,
        notas: formData.notas || undefined,
      },
      {
        onSuccess: (criado) => {
          setFormData(EMPTY_LEAD_FORM);
          onOpenChange(false);
          onCriado?.(criado.id);
        },
        onError: (err) => {
          const erro = parseCapacidadeError(err);
          if (!erro) return;
          analytics.track("trial_limite_atingido", { recurso: erro.recurso, limite: erro.limite });
          setCapacidade(erro);
        },
      }
    );
  };

  return (
    <>
      {capacidade && (
        <DesbloqueioNivel
          open
          onOpenChange={(o) => !o && setCapacidade(null)}
          recurso={capacidade.recurso}
          limite={capacidade.limite}
          isAdmin={isAdmin}
        />
      )}
      <LeadFormDialog
        open={open}
        onOpenChange={onOpenChange}
        mode="create"
        formData={formData}
        onFormChange={setFormData}
        onSubmit={salvar}
        isPending={createLead.isPending}
        members={members}
      />
    </>
  );
}
