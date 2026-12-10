import { AlertTriangle } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/date-picker";
import { Textarea } from "@/components/ui/textarea";
import type { DisciplinaResponsavel } from "@/types/projetos";

interface Props {
  disciplinas: DisciplinaResponsavel[];
  concludingDiscIdx: number | null;
  setConcludingDiscIdx: (v: number | null) => void;
  concludingDate: string;
  setConcludingDate: (v: string) => void;
  onConcluir: (idx: number, date: string) => Promise<unknown> | void;
  justificativaDialog: { discIdx: number; newStatus: string } | null;
  setJustificativaDialog: (v: { discIdx: number; newStatus: string } | null) => void;
  justificativaText: string;
  setJustificativaText: (v: string) => void;
  onJustificativaConfirm: () => void;
}

/**
 * Confirmações de conclusão e de justificativa de atraso de uma disciplina.
 *
 * Migração Q5 (lote estrutural dez/2026): os três diálogos passam pelo
 * `ConfirmDialog` oficial. Os dois com campo usam o slot `children` e
 * `confirmDisabled` — o confirmar só habilita com o campo válido, para o
 * diálogo nunca fechar sem executar a ação. Títulos e copy mantidos
 * verbatim (testes de `ProjectDetailDialog` assertam o texto).
 */
export function DisciplinaConfirmDialogs({
  disciplinas,
  concludingDiscIdx,
  setConcludingDiscIdx,
  concludingDate,
  setConcludingDate,
  onConcluir,
  justificativaDialog,
  setJustificativaDialog,
  justificativaText,
  setJustificativaText,
  onJustificativaConfirm,
}: Props) {
  return (
    <>
      {/* Confirmação de conclusão */}
      <ConfirmDialog
        open={concludingDiscIdx !== null}
        onOpenChange={(o) => {
          if (!o) setConcludingDiscIdx(null);
        }}
        title="Confirmar conclusão"
        description={
          <>
            A disciplina <strong>{concludingDiscIdx !== null && disciplinas[concludingDiscIdx]?.disciplina}</strong>{" "}
            será marcada como <strong>Concluída</strong>. Informe a data real da entrega abaixo.
          </>
        }
        variant="default"
        confirmDisabled={!concludingDate}
        onConfirm={async () => {
          if (concludingDiscIdx === null || !concludingDate) return;
          const idx = concludingDiscIdx;
          const date = concludingDate;
          setConcludingDiscIdx(null);
          await onConcluir(idx, date);
        }}
      >
        <div className="space-y-1.5">
          <Label className="text-xs">Data final</Label>
          <DatePicker
            value={concludingDate || undefined}
            onChange={(v) => setConcludingDate(v || "")}
            maxDate={new Date().toISOString().split("T")[0]}
          />
          <p className="text-xs text-muted-foreground">
            Use a data em que o trabalho foi de fato entregue, não a data administrativa de hoje.
          </p>
        </div>
      </ConfirmDialog>

      {/* Justificativa de atraso */}
      <ConfirmDialog
        open={!!justificativaDialog}
        onOpenChange={(o) => {
          if (!o) {
            setJustificativaDialog(null);
            setJustificativaText("");
          }
        }}
        title={
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-danger-mid" />
            Justificativa de atraso obrigatória
          </span>
        }
        description={
          <>
            A disciplina{" "}
            <strong>{justificativaDialog !== null && disciplinas[justificativaDialog.discIdx]?.disciplina}</strong>{" "}
            está atrasada. Informe a justificativa para continuar.
          </>
        }
        variant="default"
        confirmDisabled={!justificativaText.trim()}
        onConfirm={onJustificativaConfirm}
      >
        <div>
          <Label className="text-sm mb-2 block">Justificativa</Label>
          <Textarea
            value={justificativaText}
            onChange={(e) => setJustificativaText(e.target.value)}
            placeholder="Explique o motivo do atraso..."
            className="min-h-[80px]"
            autoFocus
          />
        </div>
      </ConfirmDialog>
    </>
  );
}

export function DisciplinaExcluirDialog({
  nome,
  open,
  onClose,
  onConfirm,
}: {
  nome?: string;
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      onConfirm={onConfirm}
      title="Excluir disciplina?"
      itemName={nome}
      description="A disciplina e seus dados serão removidos. Esta ação não pode ser desfeita."
      confirmText="Excluir disciplina"
    />
  );
}
