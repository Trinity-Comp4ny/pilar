import { useEffect, useState } from "react";
import { format } from "date-fns";
import { FormDialog } from "@/components/FormDialog";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { TipoLancamentoChips, type NovoLancamentoEscolha } from "./TipoLancamentoChips";
import { toast } from "sonner";
import { getSafeErrorMessage } from "@/lib/safeError";
import { supabase } from "@/integrations/supabase/client";
import { formatCurrencyInput, formatValorToInput, parseCurrencyString } from "@/lib/currencyUtils";

interface Conta {
  id: string;
  nome: string;
}

interface TransferenciaFormProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  transferencia?: {
    id: string;
    conta_id: string | null;
    contraparte_id: string | null;
    valor: number;
    data_vencimento: string;
    descricao: string;
    status: string;
    observacao?: string | null;
  } | null;
  onSaved: () => void;
  /** Em "nova": mostra as abas de tipo e avisa a troca. */
  onTipoChange?: (tipo: NovoLancamentoEscolha) => void;
}

const formatDateInput = (iso: string) => iso.slice(0, 10);

export function TransferenciaFormDialog({
  open,
  onOpenChange,
  transferencia,
  onSaved,
  onTipoChange,
}: TransferenciaFormProps) {
  const isEdit = Boolean(transferencia);
  const [contas, setContas] = useState<Conta[]>([]);
  const [saving, setSaving] = useState(false);

  // Data local (não UTC): à noite no Brasil o toISOString já está no dia seguinte.
  const today = format(new Date(), "yyyy-MM-dd");

  const [form, setForm] = useState({
    conta_origem_id: "",
    conta_destino_id: "",
    valor: "",
    data: today,
    descricao: "",
    status: "Concluída",
    observacao: "",
  });

  useEffect(() => {
    if (!open) return;
    supabase
      .from("contas")
      .select("id, nome")
      .is("deleted_at", null)
      .order("nome")
      .then(({ data }) => setContas((data ?? []) as Conta[]));
  }, [open]);

  useEffect(() => {
    if (transferencia) {
      setForm({
        conta_origem_id: transferencia.conta_id ?? "",
        conta_destino_id: transferencia.contraparte_id ?? "",
        valor: formatValorToInput(transferencia.valor),
        data: formatDateInput(transferencia.data_vencimento),
        descricao: transferencia.descricao ?? "",
        status: transferencia.status ?? "Concluída",
        observacao: transferencia.observacao ?? "",
      });
    } else {
      setForm({
        conta_origem_id: "",
        conta_destino_id: "",
        valor: "",
        data: today,
        descricao: "",
        status: "Concluída",
        observacao: "",
      });
    }
  }, [transferencia, open]);

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const handleSave = async () => {
    if (!form.conta_origem_id || !form.conta_destino_id) {
      toast.error("Selecione conta de origem e destino");
      return;
    }
    if (form.conta_origem_id === form.conta_destino_id) {
      toast.error("Origem e destino devem ser diferentes");
      return;
    }
    const valor = parseCurrencyString(form.valor);
    if (!valor || valor <= 0) {
      toast.error("Valor inválido");
      return;
    }
    if (!form.data) {
      toast.error("Data obrigatória");
      return;
    }

    setSaving(true);
    try {
      if (isEdit && transferencia) {
        const { error } = await supabase.rpc("rpc_editar_transferencia", {
          p_id: transferencia.id,
          p_conta_origem_id: form.conta_origem_id,
          p_conta_destino_id: form.conta_destino_id,
          p_valor: valor,
          p_data: form.data,
          p_descricao: form.descricao.trim() || null,
          p_status: form.status,
          p_observacao: form.observacao.trim() || null,
        } as never);
        if (error) throw error;
        toast.success("Transferência atualizada");
      } else {
        const { error } = await supabase.rpc("rpc_criar_transferencia", {
          p_conta_origem_id: form.conta_origem_id,
          p_conta_destino_id: form.conta_destino_id,
          p_valor: valor,
          p_data: form.data,
          p_descricao: form.descricao.trim() || null,
          p_status: form.status,
          p_observacao: form.observacao.trim() || null,
        } as never);
        if (error) throw error;
        toast.success("Transferência criada");
      }
      onSaved();
      onOpenChange(false);
    } catch (e) {
      toast.error("Não foi possível salvar", {
        description: getSafeErrorMessage(e, "Confira os dados e tente de novo."),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? "Editar transferência" : onTipoChange ? "Novo lançamento" : "Nova transferência"}
      description={isEdit ? "Altere os campos e salve" : "Campos obrigatórios marcados com *"}
      // Mesma largura de despesa e receita: trocar o tipo não pode mexer no tamanho do modal.
      size="lg"
      onSubmit={handleSave}
      isPending={saving}
      submitLabel={isEdit ? "Atualizar" : "Criar"}
    >
      {!isEdit && onTipoChange && <TipoLancamentoChips value="transferencia" onChange={onTipoChange} />}
      <p className="text-sm font-semibold text-ink">De onde para onde</p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Conta de origem *</Label>
          <Select value={form.conta_origem_id} onValueChange={(v) => set("conta_origem_id", v)}>
            <SelectTrigger>
              <SelectValue placeholder="Selecionar..." />
            </SelectTrigger>
            <SelectContent>
              {contas.map((c) => (
                <SelectItem key={c.id} value={c.id} disabled={c.id === form.conta_destino_id}>
                  {c.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Conta de destino *</Label>
          <Select value={form.conta_destino_id} onValueChange={(v) => set("conta_destino_id", v)}>
            <SelectTrigger>
              <SelectValue placeholder="Selecionar..." />
            </SelectTrigger>
            <SelectContent>
              {contas.map((c) => (
                <SelectItem key={c.id} value={c.id} disabled={c.id === form.conta_origem_id}>
                  {c.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <p className="text-sm font-semibold text-ink">Valor e data</p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Valor *</Label>
          <Input
            inputMode="numeric"
            value={form.valor}
            onChange={(e) => set("valor", formatCurrencyInput(e.target.value))}
            placeholder="R$ 0,00"
          />
        </div>
        <div>
          <Label>Data *</Label>
          <DatePicker value={form.data} onChange={(v) => set("data", v)} />
        </div>
      </div>

      <p className="text-sm font-semibold text-ink">Detalhes</p>
      <div>
        <Label>Descrição</Label>
        <Input value={form.descricao} onChange={(e) => set("descricao", e.target.value)} placeholder="Opcional" />
      </div>

      <div>
        <Label>Qual a situação da transferência?</Label>
        <EscolhaChips
          ariaLabel="Qual a situação da transferência?"
          opcoes={[
            { value: "Concluída", label: "Concluída" },
            { value: "Pendente", label: "Pendente" },
          ]}
          value={form.status}
          onChange={(v) => set("status", v)}
        />
      </div>

      <div>
        <Label>Observação</Label>
        <Textarea
          value={form.observacao}
          onChange={(e) => set("observacao", e.target.value)}
          rows={2}
          placeholder="Opcional"
        />
      </div>
    </FormDialog>
  );
}
