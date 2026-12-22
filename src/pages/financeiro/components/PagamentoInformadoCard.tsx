import { useState } from "react";
import { format } from "date-fns";
import { Check, FileText } from "lucide-react";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatDate, formatDateTime } from "@/lib/format";
import { getRpcErrorMessage } from "@/lib/safeError";
import { useContasOpcoes } from "@/hooks/useContasOpcoes";
import {
  useComprovanteUrl,
  useDecidirPagamentoInformado,
  type PagamentoInformado,
} from "@/hooks/usePagamentosInformados";

interface Props {
  informe: PagamentoInformado;
  /** A parcela já diz em que conta o dinheiro entra. */
  temConta: boolean;
  canEdit: boolean;
  onDecidido: () => void;
  /** Entrou menos (ou mais, com juros) que a parcela: abre o registro com valor, juros e desconto. */
  onOutroValor?: () => void;
}

/** O cliente informou o pagamento pelo portal: ver o comprovante, confirmar a baixa ou recusar com o motivo. */
export function PagamentoInformadoCard({ informe, temConta, canEdit, onDecidido, onOutroValor }: Props) {
  const hoje = format(new Date(), "yyyy-MM-dd");
  const [aberto, setAberto] = useState<"confirmar" | "recusar" | null>(null);
  const [data, setData] = useState(informe.data_pagamento);
  const [conta, setConta] = useState("");
  const [motivo, setMotivo] = useState("");
  const comprovante = useComprovanteUrl(informe.comprovante_path);
  const contas = useContasOpcoes(aberto === "confirmar" && !temConta);
  const decidir = useDecidirPagamentoInformado();

  async function enviar() {
    try {
      await decidir.mutateAsync(
        aberto === "confirmar"
          ? { id: informe.id, confirmar: true, data, conta: conta || undefined }
          : { id: informe.id, confirmar: false, motivo }
      );
      toast.success(aberto === "confirmar" ? "Recebimento confirmado" : "Comprovante recusado", {
        description: aberto === "confirmar" ? undefined : "O cliente vê o motivo no portal e pode enviar outro.",
      });
      setAberto(null);
      onDecidido();
    } catch (error) {
      toast.error(getRpcErrorMessage(error, "Não foi possível salvar. Tente de novo em instantes."));
    }
  }

  return (
    <section
      aria-label="Pagamento informado pelo cliente"
      className="space-y-3 rounded-xl border border-info-mid-border bg-info-soft p-4"
    >
      <div>
        <h3 className="text-sm font-semibold">Cliente informou o pagamento</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {informe.informado_por_nome} · pago em {formatDate(informe.data_pagamento)} · enviado em{" "}
          {formatDateTime(informe.created_at)}
        </p>
      </div>
      {informe.observacao && <p className="whitespace-pre-line text-sm">{informe.observacao}</p>}
      {comprovante.isError ? (
        <p role="alert" className="text-xs text-danger-mid">
          Não foi possível abrir o comprovante agora. Feche e abra este lançamento de novo.
        </p>
      ) : (
        <Button asChild variant="outline" size="sm" className="max-w-full">
          <a
            href={comprovante.data}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={!comprovante.data}
            title={informe.comprovante_nome}
          >
            <FileText aria-hidden="true" />
            Ver comprovante
          </a>
        </Button>
      )}
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button variant="brand" className="flex-1" onClick={() => setAberto("confirmar")}>
            <Check aria-hidden="true" />
            Confirmar recebimento
          </Button>
          <Button variant="outline" onClick={() => setAberto("recusar")}>
            Recusar
          </Button>
          {onOutroValor && (
            <Button variant="ghost" className="w-full" onClick={onOutroValor}>
              Entrou outro valor
            </Button>
          )}
        </div>
      )}

      <FormDialog
        open={aberto === "confirmar"}
        onOpenChange={(v) => !v && setAberto(null)}
        title="Confirmar recebimento"
        description="Confira no extrato se o dinheiro entrou. A parcela passa para Recebido."
        size="sm"
        onSubmit={enviar}
        submitLabel="Confirmar recebimento"
        isPending={decidir.isPending}
        submitDisabled={!data || data > hoje || (!temConta && !conta)}
      >
        <div className="space-y-1.5">
          <Label htmlFor="informe-data">Data do recebimento</Label>
          <DatePicker id="informe-data" value={data} onChange={setData} maxDate={hoje} clearable={false} />
        </div>
        {!temConta && (
          <div className="space-y-1.5">
            <Label htmlFor="informe-conta">Conta *</Label>
            <Select value={conta} onValueChange={setConta}>
              <SelectTrigger id="informe-conta" aria-label="Conta">
                <SelectValue placeholder="Em qual conta o dinheiro entrou" />
              </SelectTrigger>
              <SelectContent>
                {contas.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </FormDialog>

      <FormDialog
        open={aberto === "recusar"}
        onOpenChange={(v) => !v && setAberto(null)}
        title="Recusar comprovante"
        description="A parcela continua em aberto. O cliente vê o motivo no portal e pode enviar outro comprovante."
        size="sm"
        onSubmit={enviar}
        submitLabel="Recusar comprovante"
        submitVariant="destructive"
        isPending={decidir.isPending}
        submitDisabled={!motivo.trim()}
      >
        <div className="space-y-1.5">
          <Label htmlFor="informe-motivo">Motivo</Label>
          <Textarea
            id="informe-motivo"
            value={motivo}
            maxLength={500}
            rows={3}
            placeholder="Ex.: o valor do comprovante é menor que o da parcela"
            onChange={(e) => setMotivo(e.target.value)}
          />
        </div>
      </FormDialog>
    </section>
  );
}
