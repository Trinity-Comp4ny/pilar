import { useState } from "react";
import { FormDialog } from "@/components/FormDialog";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/** Os mesmos que o painel "Por que perdemos" soma. */
const MOTIVOS = ["Preço", "Prazo", "Sem resposta", "Escopo", "Concorrente", "Projeto cancelado"];
const OUTRO = "Outro";
const OPCOES = [...MOTIVOS, OUTRO].map((m) => ({ value: m, label: m }));

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isPending: boolean;
  onConfirm: (motivo: string) => void;
};

/** Marcar o lead como perdido: um toque no motivo; o detalhe só é obrigatório em "Outro". */
export function LeadMotivoPerdasDialog({ open, onOpenChange, isPending, onConfirm }: Props) {
  const [motivo, setMotivo] = useState<string | null>(null);
  const [detalhe, setDetalhe] = useState("");
  const texto = detalhe.trim();

  const mudar = (aberto: boolean) => {
    if (!aberto) {
      setMotivo(null);
      setDetalhe("");
    }
    onOpenChange(aberto);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={mudar}
      title="Por que perdemos?"
      size="sm"
      onSubmit={() => {
        if (motivo) onConfirm(motivo === OUTRO ? texto : texto ? `${motivo}: ${texto}` : motivo);
      }}
      submitLabel="Marcar como perdido"
      submitVariant="destructive"
      submitDisabled={!motivo || (motivo === OUTRO && !texto)}
      isPending={isPending}
    >
      <div className="space-y-4">
        <EscolhaChips ariaLabel="Motivo da perda" opcoes={OPCOES} value={motivo} onChange={setMotivo} />
        <div className="space-y-1.5">
          <Label htmlFor="perda-detalhe">{motivo === OUTRO ? "Qual foi o motivo" : "Detalhe (opcional)"}</Label>
          <Textarea id="perda-detalhe" value={detalhe} onChange={(e) => setDetalhe(e.target.value)} rows={2} />
        </div>
      </div>
    </FormDialog>
  );
}
