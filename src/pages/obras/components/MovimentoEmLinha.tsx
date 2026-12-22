import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { MoneyInput } from "@/components/forms/MoneyInput";
import { formatDateLocal } from "@/lib/businessDays";
import { parseCurrencyString } from "@/lib/currencyUtils";
import { TIPO_MOVIMENTO_OPCOES } from "@/lib/obras";
import { useSaveMovimento, type MaterialComMovimentos } from "@/pages/obras/hooks/useObraEstoque";

/** Entrada ou baixa de um material que já está na lista, sem abrir modal. Etapa e observações ficam em Editar. */
export function MovimentoEmLinha({
  obraId,
  material,
  onFechar,
}: {
  obraId: string;
  material: MaterialComMovimentos;
  onFechar: () => void;
}) {
  const salvar = useSaveMovimento(obraId);
  const hoje = formatDateLocal(new Date());
  const [tipo, setTipo] = useState<"entrada" | "baixa">("entrada");
  const [quantidade, setQuantidade] = useState("");
  const [data, setData] = useState(hoje);
  const [valor, setValor] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  const enviar = async () => {
    const q = Number(quantidade.replace(",", ".").trim());
    if (!Number.isFinite(q) || q <= 0) {
      setErro("Informe uma quantidade maior que zero.");
      return;
    }
    try {
      await salvar.mutateAsync({
        obra_material_id: material.id,
        tipo,
        quantidade: q,
        data,
        obra_frente_id: null,
        valor_unitario: tipo === "entrada" && valor ? parseCurrencyString(valor) : null,
        observacoes: null,
      });
      toast.success(tipo === "entrada" ? "Entrada registrada" : "Baixa registrada");
      onFechar();
    } catch (e) {
      toast.error("Não foi possível salvar", { description: e instanceof Error ? e.message : "Tente novamente" });
    }
  };

  return (
    <form
      aria-label={`Movimento de ${material.nome}`}
      className="mt-3 space-y-2 border-t border-border pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        void enviar();
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <EscolhaChips
          ariaLabel="Entrada ou baixa"
          opcoes={TIPO_MOVIMENTO_OPCOES}
          value={tipo}
          onChange={(v) => setTipo(v as "entrada" | "baixa")}
        />
        <Input
          autoFocus
          inputMode="decimal"
          value={quantidade}
          onChange={(e) => {
            setQuantidade(e.target.value);
            setErro(null);
          }}
          placeholder={`Quantidade (${material.unidade})`}
          aria-label={`Quantidade em ${material.unidade}`}
          aria-invalid={!!erro}
          className="h-9 w-40"
        />
        <DatePicker value={data} onChange={(v) => setData(v || hoje)} className="h-9 w-40" />
        {tipo === "entrada" && (
          <MoneyInput
            value={valor}
            onChange={setValor}
            placeholder="Valor unitário"
            aria-label="Valor unitário (opcional)"
            className="h-9 w-36"
          />
        )}
        <div className="ml-auto flex gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" variant="brand" size="sm" loading={salvar.isPending}>
            Registrar
          </Button>
        </div>
      </div>
      {erro && (
        <p role="alert" className="text-xs text-danger-strong">
          {erro}
        </p>
      )}
    </form>
  );
}
