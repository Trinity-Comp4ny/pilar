import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { avisarFalhaAnexos, enviarAnexos } from "@/hooks/useLancamentoAnexos";
import { supabase } from "@/integrations/supabase/client";
import { palpiteTipo } from "@/lib/anexosLancamento";
import { formatCurrency, formatDate } from "@/lib/format";

type Props = {
  arquivo: File;
  valor: number | null;
  pago: boolean;
  onFechar: () => void;
  onAnexado: (descricao: string) => void;
};

const CAMPOS = "id, descricao, valor, status, data_vencimento, grupo_parcela";

/** As de mesmo valor primeiro, depois as mais recentes. */
async function despesasParaAnexar(valor: number | null) {
  const base = () =>
    supabase.from("despesas").select(CAMPOS).is("deleted_at", null).order("data_vencimento", { ascending: false });
  const [iguais, recentes] = await Promise.all([valor ? base().eq("valor", valor).limit(10) : null, base().limit(40)]);
  if (iguais?.error) throw iguais.error;
  if (recentes.error) throw recentes.error;
  const primeiras = iguais?.data ?? [];
  const ids = new Set(primeiras.map((d) => d.id));
  return [...primeiras, ...(recentes.data ?? []).filter((d) => !ids.has(d.id))];
}

/** Guarda o arquivo da conversa em uma despesa que já existe. */
export function AnexarADespesa({ arquivo, valor, pago, onFechar, onAnexado }: Props) {
  const queryClient = useQueryClient();
  const { data: despesas, isError } = useQuery({
    queryKey: ["chat-despesas-para-anexar", valor],
    queryFn: () => despesasParaAnexar(valor),
  });
  const [escolhida, setEscolhida] = useState<string>();
  const [salvando, setSalvando] = useState(false);
  // Só uma do mesmo valor: já vem escolhida.
  const iguais = despesas?.filter((d) => d.valor === valor) ?? [];
  const id = escolhida ?? (iguais.length === 1 ? iguais[0].id : undefined);

  const salvar = async () => {
    const despesa = despesas?.find((d) => d.id === id);
    if (!despesa) return;
    setSalvando(true);
    try {
      const falhas = await enviarAnexos({ tipo: "despesa", id: despesa.id, grupoParcela: despesa.grupo_parcela }, [
        { id: despesa.id, arquivo, tipo: palpiteTipo(arquivo.name, pago) },
      ]);
      if (falhas.length > 0) {
        avisarFalhaAnexos(falhas);
        return;
      }
      void queryClient.invalidateQueries();
      toast.success("Arquivo anexado");
      onAnexado(despesa.descricao);
      onFechar();
    } finally {
      setSalvando(false);
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onFechar()}
      title="Anexar a uma despesa"
      description={arquivo.name}
      size="sm"
      submitLabel="Anexar"
      onSubmit={() => void salvar()}
      isPending={salvando}
      submitDisabled={!id}
    >
      <div className="space-y-2">
        <Label htmlFor="despesa-do-anexo">Despesa</Label>
        {isError ? (
          <p role="alert" className="text-sm text-danger-strong">
            Não deu para buscar as despesas. Feche e tente de novo.
          </p>
        ) : !despesas ? (
          <Skeleton className="h-10 w-full" />
        ) : despesas.length === 0 ? (
          <p className="text-sm text-muted-foreground">Ainda não há despesas lançadas.</p>
        ) : (
          <Select value={id} onValueChange={setEscolhida}>
            <SelectTrigger id="despesa-do-anexo">
              <SelectValue placeholder="Escolha a despesa" />
            </SelectTrigger>
            <SelectContent>
              {despesas.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {[d.descricao, formatCurrency(d.valor), d.data_vencimento && formatDate(d.data_vencimento)]
                    .filter(Boolean)
                    .join(", ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
    </FormDialog>
  );
}
