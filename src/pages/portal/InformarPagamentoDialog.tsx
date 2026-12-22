import { useRef, useState } from "react";
import { format } from "date-fns";
import { FileText, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { mensagemDaFunction } from "@/lib/edgeError";
import { reportInvokeError } from "@/lib/monitoring";
import { useInformarPagamento, type ParcelaPortal } from "@/hooks/usePortalFinanceiro";

const TIPOS = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;

/** O cliente avisa que pagou e anexa o comprovante. Quem dá a baixa é o escritório, ao conferir. */
export function InformarPagamentoDialog({ parcela, onClose }: { parcela: ParcelaPortal; onClose: () => void }) {
  const formatCurrency = useMoneyMask();
  const informar = useInformarPagamento();
  const hoje = format(new Date(), "yyyy-MM-dd");
  const [data, setData] = useState(hoje);
  const [observacao, setObservacao] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erroArquivo, setErroArquivo] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  function escolher(novo: File) {
    if (!TIPOS.includes(novo.type)) return setErroArquivo("Envie o comprovante em PDF ou imagem (JPG, PNG).");
    if (novo.size > MAX_BYTES) return setErroArquivo("O comprovante pode ter até 10 MB.");
    setErroArquivo(null);
    setArquivo(novo);
  }

  async function enviar() {
    if (!arquivo) return;
    try {
      await informar.mutateAsync({ receitaId: parcela.id, dataPagamento: data, observacao, arquivo });
      toast.success("Comprovante enviado", { description: "O escritório vai conferir e confirmar o recebimento." });
      onClose();
    } catch (error) {
      reportInvokeError(error, "portal-informar-pagamento");
      toast.error("Não foi possível enviar o comprovante", {
        description: await mensagemDaFunction(error, "Tente novamente em instantes ou fale com o escritório."),
      });
    }
  }

  return (
    <FormDialog
      open
      onOpenChange={(aberto) => !aberto && onClose()}
      title="Informar pagamento"
      description={`${parcela.descricao} · ${formatCurrency(parcela.valor)}`}
      size="sm"
      onSubmit={enviar}
      submitLabel="Enviar comprovante"
      isPending={informar.isPending}
      submitDisabled={!arquivo || !data || data > hoje}
    >
      <div className="space-y-1.5">
        <Label htmlFor="pagamento-data">Data do pagamento</Label>
        <DatePicker id="pagamento-data" value={data} onChange={setData} maxDate={hoje} clearable={false} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pagamento-comprovante">Comprovante</Label>
        {arquivo ? (
          <div className="flex items-center gap-2 rounded-lg border p-2 pl-3 text-sm">
            <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{arquivo.name}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Remover comprovante"
              disabled={informar.isPending}
              onClick={() => setArquivo(null)}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full border-dashed"
            onClick={() => inputRef.current?.click()}
          >
            <Paperclip aria-hidden="true" />
            Anexar comprovante
          </Button>
        )}
        <input
          ref={inputRef}
          id="pagamento-comprovante"
          type="file"
          accept={TIPOS.join(",")}
          className="hidden"
          onChange={(e) => {
            const novo = e.target.files?.[0];
            e.target.value = "";
            if (novo) escolher(novo);
          }}
        />
        {erroArquivo ? (
          <p role="alert" className="text-xs text-danger-mid">
            {erroArquivo}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">PDF ou imagem, até 10 MB.</p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pagamento-observacao">Observação (opcional)</Label>
        <Textarea
          id="pagamento-observacao"
          value={observacao}
          maxLength={500}
          rows={2}
          onChange={(e) => setObservacao(e.target.value)}
        />
      </div>
    </FormDialog>
  );
}
