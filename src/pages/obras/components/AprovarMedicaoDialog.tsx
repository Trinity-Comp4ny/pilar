import { useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { NumberInput } from "@/components/forms/NumberInput";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { getSafeErrorMessage } from "@/lib/safeError";
import { PAGO_POR_OPCOES, type PagoPor } from "@/lib/obras";
import { useAprovarMedicao } from "@/pages/obras/hooks/useMedicoesEmpreiteiro";
import {
  lerQuantidade,
  quantidadeSugerida,
  type Conferencia,
  type MedicaoEmpreiteiro,
} from "@/pages/obras/lib/medicaoEmpreiteiro";
import { ConferenciaMedicao } from "./ConferenciaMedicao";

/** Confere e aprova. É aqui que a despesa nasce na conta da obra (SPEC 218). */
export function AprovarMedicaoDialog({
  onClose,
  obraId,
  medicao,
  conferencia,
  empreiteiro,
}: {
  onClose: () => void;
  obraId: string;
  medicao: MedicaoEmpreiteiro;
  conferencia: Conferencia | null;
  empreiteiro: string;
}) {
  const formatCurrency = useMoneyMask();
  const aprovar = useAprovarMedicao(obraId);
  const cobrada = Number(medicao.quantidade_cobrada);
  const [quantidade, setQuantidade] = useState(() =>
    String(quantidadeSugerida(cobrada, conferencia) ?? "").replace(".", ",")
  );
  const [data, setData] = useState(format(new Date(), "yyyy-MM-dd"));
  const [pagoPor, setPagoPor] = useState<PagoPor>("cliente");
  const [seguraPortal, setSeguraPortal] = useState(false);
  const qtd = lerQuantidade(quantidade);

  const enviar = async () => {
    if (qtd === null || !data) return;
    try {
      await aprovar.mutateAsync({ id: medicao.id, quantidade: qtd, data, pagoPor, confirmadaPortal: !seguraPortal });
      toast.success("Medição aprovada", { description: "A despesa entrou na conta da obra." });
      onClose();
    } catch (e) {
      toast.error("Não foi possível aprovar", { description: getSafeErrorMessage(e, "Tente de novo.") });
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={`Conferir ${medicao.servico}`}
      description={empreiteiro}
      onSubmit={() => void enviar()}
      isPending={aprovar.isPending}
      submitDisabled={qtd === null || !data}
      submitLabel="Aprovar e lançar despesa"
    >
      <div className="space-y-4">
        <ConferenciaMedicao
          conferencia={conferencia}
          cobrada={cobrada}
          unidade={medicao.unidade}
          medidoAte={medicao.medido_ate}
        />
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="apr-qtd">Quantidade a pagar ({medicao.unidade})</Label>
            <NumberInput id="apr-qtd" allowDecimal value={quantidade} onChange={setQuantidade} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="apr-data">Data da despesa</Label>
            <DatePicker id="apr-data" value={data} onChange={setData} />
          </div>
        </div>
        <p className="flex justify-between text-sm text-ink">
          <span>Vai para a conta da obra</span>
          <span className="font-medium tabular-nums">
            {formatCurrency((qtd ?? 0) * Number(medicao.valor_unitario))}
          </span>
        </p>
        <div className="space-y-1.5">
          <Label>Com que dinheiro foi pago?</Label>
          <EscolhaChips
            ariaLabel="Com que dinheiro foi pago?"
            opcoes={PAGO_POR_OPCOES}
            value={pagoPor}
            onChange={(v) => setPagoPor(v as PagoPor)}
          />
        </div>
        <div className="flex items-start justify-between gap-3 rounded-lg border p-3">
          <div className="space-y-0.5">
            <Label htmlFor="apr-segura">Segurar do portal</Label>
            <p className="text-xs text-muted-foreground">Não aparece para o cliente até você liberar.</p>
          </div>
          <Switch id="apr-segura" checked={seguraPortal} onCheckedChange={setSeguraPortal} />
        </div>
      </div>
    </FormDialog>
  );
}
