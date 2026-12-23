import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { UseFormReturn } from "react-hook-form";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { useFinanceAuxData } from "../hooks/useFinanceAuxData";
import { FORMAS_PAGAMENTO } from "../hooks/useLancamentosFiltersData";
import { faturaDaCompra } from "../lib/faturaDaCompra";
import type { FormData, FormInput } from "../lib/lancamentoFormSchema";

interface Props {
  form: UseFormReturn<FormInput, unknown, FormData>;
  aux: Pick<ReturnType<typeof useFinanceAuxData>, "contas" | "cartoes">;
  isReceita: boolean;
  isEdit: boolean;
  /** Parcela de um grupo: a fatura mostrada seria a da compra, não a dela. */
  daSerie: boolean;
  data: string | undefined;
  onData: (iso: string) => void;
}

/** O nome da data segue o que a pessoa está registrando: quem já pagou não pensa em "vencimento". */
function rotuloDaData({ noCredito, efetivado, isEdit, isReceita }: Record<string, boolean>) {
  if (noCredito) return "Data da compra";
  // Na edição a data real do pagamento é preservada à parte: aqui se muda só o vencimento.
  if (isEdit || !efetivado) return "Vencimento";
  return isReceita ? "Data do recebimento" : "Data do pagamento";
}

/** Como, de onde, quando e em quantas vezes: tudo à vista, porque um campo depende do outro. */
export function CamposPagamento({ form, aux, isReceita, isEdit, daSerie, data, onData }: Props) {
  const erros = form.formState.errors;
  const forma = form.watch("formaPagamento");
  const status = form.watch("status") ?? "";
  const efetivado = status === "Recebida" || status === "Pago";
  const noCartao = !isReceita && (forma === "Cartão de Crédito" || forma === "Cartão de Débito");
  const noCredito = noCartao && forma === "Cartão de Crédito";
  const cartoes = aux.cartoes.filter((c) => c.tipo === (noCredito ? "credito" : "debito"));
  // No modo cartão o campo Conta some: o erro "efetivado sem conta" (path contaId) aparece no cartão.
  const erroOrigem = noCartao ? (erros.cartaoId ?? erros.contaId) : erros.contaId;

  // Compra no crédito: a data é a da compra e quem vence é a fatura.
  const dataCompra = form.watch("dataVencimento");
  const cartaoEscolhido = noCredito ? cartoes.find((c) => c.id === form.watch("cartaoId")) : undefined;
  const fatura = cartaoEscolhido && dataCompra ? faturaDaCompra(dataCompra, cartaoEscolhido) : null;
  const parcelado = (parseInt(form.watch("parcelas") || "1") || 1) > 1;

  return (
    <>
      <div className="space-y-1.5">
        <Label>Forma de pagamento</Label>
        <Select value={forma} onValueChange={(v) => form.setValue("formaPagamento", v)}>
          <SelectTrigger aria-label="Forma de pagamento" className="h-9">
            <SelectValue placeholder="Selecione" />
          </SelectTrigger>
          <SelectContent>
            {FORMAS_PAGAMENTO.map((f) => (
              <SelectItem key={f} value={f}>
                {f}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label>
          {noCartao ? forma : "Conta"}
          {efetivado && <span className="ml-0.5 text-destructive">*</span>}
        </Label>
        <Select
          key={noCartao ? "cartao" : "conta"}
          value={form.watch(noCartao ? "cartaoId" : "contaId")}
          onValueChange={(v) => form.setValue(noCartao ? "cartaoId" : "contaId", v)}
        >
          <SelectTrigger className={cn("h-9", erroOrigem && "border-destructive")}>
            <SelectValue placeholder={noCartao ? "Selecione o cartão" : "Selecione a conta"} />
          </SelectTrigger>
          <SelectContent>
            {(noCartao ? cartoes : aux.contas).map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {erroOrigem && <p className="text-xs text-destructive">{erroOrigem.message}</p>}
        {noCartao && cartoes.length === 0 && (
          <p className="text-xs text-muted-foreground">
            Nenhum cartão de {noCredito ? "crédito" : "débito"} cadastrado. O cadastro fica em Carteira.
          </p>
        )}
        {fatura && !daSerie && (
          <p className="text-xs text-muted-foreground">
            {parcelado ? "A 1ª parcela entra" : "Entra"} na fatura de {format(fatura.mes, "MMMM", { locale: ptBR })},
            que vence em {format(fatura.vencimento, "dd/MM")}.
          </p>
        )}
      </div>

      {/* No crédito quem se paga é a fatura. */}
      {(!noCredito || status === "Pago") && (
        <div className="space-y-1.5">
          <Label>Situação</Label>
          <EscolhaChips
            ariaLabel="Situação"
            opcoes={["Pendente", isReceita ? "Recebida" : "Pago"].map((s) => ({ value: s, label: s }))}
            value={status || null}
            onChange={(v) => form.setValue("status", v)}
          />
        </div>
      )}

      <div className="space-y-1.5">
        <Label>{rotuloDaData({ noCredito, efetivado, isEdit, isReceita })} *</Label>
        <DatePicker
          atalhosDePrazo
          value={data}
          onChange={(v) => v && onData(v)}
          placeholder="Selecionar"
          className="h-9 text-xs"
        />
      </div>

      {!isEdit && (
        <div className="space-y-1.5">
          <Label htmlFor="parcelas">Parcelas</Label>
          <Input id="parcelas" type="number" min="1" max="60" {...form.register("parcelas")} className="h-9" />
          {erros.parcelas && <p className="text-xs text-destructive">{erros.parcelas.message}</p>}
        </div>
      )}
    </>
  );
}
