import { useState } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { useConfirmarDisciplina } from "@/hooks/useConfirmacoes";
import { RESPOSTAS, type Resposta } from "@/lib/confirmacao";
import { getSafeErrorMessage } from "@/lib/safeError";

const OPCOES: Resposta[] = ["em_andamento", "em_revisao", "concluida", "bloqueada", "nao_sei"];

export type AlvoConfirmacao = {
  disciplinaId: string;
  disciplina: string;
  projeto?: string;
  /** Situação já escolhida em um toque (ex.: "Bloqueada", que pede o motivo). */
  inicial?: Resposta;
};

/** Registrar a situação da disciplina. Grava quem respondeu; a previsão fica informada até alguém aplicar. */
export function ConfirmarDisciplinaDialog({ alvo, onClose }: { alvo: AlvoConfirmacao | null; onClose: () => void }) {
  return alvo ? <Formulario key={alvo.disciplinaId} alvo={alvo} onClose={onClose} /> : null;
}

function Formulario({ alvo, onClose }: { alvo: AlvoConfirmacao; onClose: () => void }) {
  const [resposta, setResposta] = useState<Resposta | null>(alvo.inicial ?? null);
  const [previsao, setPrevisao] = useState("");
  const [observacao, setObservacao] = useState("");
  const confirmar = useConfirmarDisciplina();
  const bloqueada = resposta === "bloqueada";
  const comPrevisao = resposta === "em_andamento" || resposta === "em_revisao" || bloqueada;

  const enviar = async () => {
    if (!resposta) return;
    try {
      await confirmar.mutateAsync({
        disciplinaId: alvo.disciplinaId,
        resposta,
        previsao: comPrevisao ? previsao : null,
        observacao,
      });
      toast.success("Situação registrada", {
        description: `${alvo.disciplina}: ${RESPOSTAS[resposta].toLowerCase()}.`,
      });
      onClose();
    } catch (e) {
      toast.error("Não foi possível registrar", { description: getSafeErrorMessage(e) });
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(aberto) => !aberto && onClose()}
      title={`Como está ${alvo.disciplina}?`}
      description={alvo.projeto}
      onSubmit={enviar}
      submitLabel="Registrar"
      isPending={confirmar.isPending}
      submitDisabled={!resposta || (bloqueada && !observacao.trim())}
    >
      <div className="space-y-4">
        <RadioGroup
          value={resposta ?? ""}
          onValueChange={(v) => setResposta(v as Resposta)}
          aria-label="Situação da disciplina"
          className="gap-1"
        >
          {OPCOES.map((o) => (
            <Label
              key={o}
              htmlFor={`resposta-${o}`}
              className="flex cursor-pointer items-center gap-3 rounded-control px-2 py-2 text-sm font-normal hover:bg-muted"
            >
              <RadioGroupItem id={`resposta-${o}`} value={o} />
              {RESPOSTAS[o]}
            </Label>
          ))}
        </RadioGroup>
        {comPrevisao && (
          <div className="space-y-1.5">
            <Label>Nova previsão (opcional)</Label>
            <DatePicker
              value={previsao || undefined}
              onChange={(v) => setPrevisao(v || "")}
              placeholder="Sem mudança"
            />
            <p className="text-xs text-muted-foreground">Fica como previsão informada. O prazo do contrato não muda.</p>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="confirmacao-obs">{bloqueada ? "O que está bloqueando?" : "Observação (opcional)"}</Label>
          <Textarea
            id="confirmacao-obs"
            value={observacao}
            maxLength={1000}
            rows={3}
            placeholder={bloqueada ? "Ex.: falta a planta revisada do cliente" : undefined}
            onChange={(e) => setObservacao(e.target.value)}
          />
        </div>
      </div>
    </FormDialog>
  );
}
