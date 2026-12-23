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
import { ehCartao, type Maquininha } from "@/lib/maquininha";
import { mostraMaquininha, mostraParcelas, mostraSituacao } from "../lib/camposPagamentoVisiveis";
import { faturaDaCompra } from "../lib/faturaDaCompra";
import type { FormData, FormInput } from "../lib/lancamentoFormSchema";

interface Props {
  form: UseFormReturn<FormInput, unknown, FormData>;
  aux: Pick<ReturnType<typeof useFinanceAuxData>, "contas" | "cartoes">;
  /** Ativas e, na edição, a do lançamento mesmo que já tenha sido excluída. */
  maquininhas: Maquininha[];
  /** Venda no cartão que a maquininha ainda não depositou. */
  caiDepois: boolean;
  isReceita: boolean;
  isEdit: boolean;
  /** Parcela de um grupo: a fatura mostrada seria a da compra, não a dela. */
  daSerie: boolean;
  data: string | undefined;
  onData: (iso: string) => void;
}

const SEM_MAQUININHA = "__nenhuma__";

/** O nome da data segue o que a pessoa está registrando: quem já pagou não pensa em "vencimento". */
function rotuloDaData({ noCredito, comMaquininha, efetivado, isEdit, isReceita }: Record<string, boolean>) {
  if (comMaquininha && !isEdit) return "Data da venda";
  if (noCredito) return "Data da compra";
  // Na edição a data real do pagamento é preservada à parte: aqui se muda só o vencimento.
  if (isEdit || !efetivado) return "Vencimento";
  return isReceita ? "Data do recebimento" : "Data do pagamento";
}

/** Como, de onde, quando e em quantas vezes: tudo à vista, porque um campo depende do outro. */
export function CamposPagamento({
  form,
  aux,
  maquininhas,
  caiDepois,
  isReceita,
  isEdit,
  daSerie,
  data,
  onData,
}: Props) {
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

  const comEscolha = mostraMaquininha(isReceita, forma, maquininhas);
  const maquininha = comEscolha ? maquininhas.find((m) => m.id === form.watch("maquininhaId")) : undefined;
  const usarMaquininha = (m: Maquininha | undefined) => {
    form.setValue("maquininhaId", m?.id ?? "");
    if (m && aux.contas.some((c) => c.id === m.conta_id)) form.setValue("contaId", m.conta_id!);
  };
  const mudarForma = (v: string) => {
    form.setValue("formaPagamento", v);
    if (!isReceita) return;
    // Só há uma maquininha: já vem escolhida.
    if (!ehCartao(v)) usarMaquininha(undefined);
    else if (!isEdit && !form.getValues("maquininhaId") && maquininhas.length === 1) usarMaquininha(maquininhas[0]);
  };

  return (
    <>
      <div className="space-y-1.5">
        <Label>Forma de pagamento</Label>
        <Select value={forma} onValueChange={mudarForma}>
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
        {isReceita && ehCartao(forma) && !comEscolha && (
          <p className="text-xs text-muted-foreground">
            Cadastre a maquininha em Carteira para ver aqui quanto você recebe sem a taxa.
          </p>
        )}
      </div>

      {comEscolha && (
        <div className="space-y-1.5">
          <Label>Maquininha</Label>
          <Select
            value={form.watch("maquininhaId") || SEM_MAQUININHA}
            onValueChange={(v) => usarMaquininha(maquininhas.find((m) => m.id === v))}
          >
            <SelectTrigger aria-label="Maquininha" className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {maquininhas.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.nome}
                </SelectItem>
              ))}
              <SelectItem value={SEM_MAQUININHA}>Sem maquininha</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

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
      {mostraSituacao({ noCredito, status, caiDepois }) && (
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
        <Label>{rotuloDaData({ noCredito, comMaquininha: !!maquininha, efetivado, isEdit, isReceita })} *</Label>
        <DatePicker
          atalhosDePrazo
          value={data}
          onChange={(v) => v && onData(v)}
          placeholder="Selecionar"
          className="h-9 text-xs"
        />
      </div>

      {mostraParcelas({ isEdit, venda: maquininha, forma }) && (
        <div className="space-y-1.5">
          <Label htmlFor="parcelas">{maquininha ? "Parcelas do cliente" : "Parcelas"}</Label>
          <Input id="parcelas" type="number" min="1" max="60" {...form.register("parcelas")} className="h-9" />
          {erros.parcelas && <p className="text-xs text-destructive">{erros.parcelas.message}</p>}
        </div>
      )}
    </>
  );
}
