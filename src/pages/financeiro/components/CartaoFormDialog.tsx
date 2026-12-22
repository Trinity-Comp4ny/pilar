import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormDialog } from "@/components/FormDialog";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { Plus } from "lucide-react";
import { formatCurrencyInput } from "@/lib/currencyUtils";
import type { ContaItem, CartaoItem } from "../hooks/useContasCartoes";

interface CartaoFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAddClick: () => void;
  // Quando false, o dialog vira controlado sem botão-gatilho próprio (o pai
  // abre via `open`). Usado na Carteira, onde "adicionar cartão" mora na conta.
  showTrigger?: boolean;
  selectedCartao: CartaoItem | null;
  contas: ContaItem[];
  nome: string;
  setNome: (v: string) => void;
  tipoCartao: "credito" | "debito";
  setTipoCartao: (v: "credito" | "debito") => void;
  diaFechamento: string;
  setDiaFechamento: (v: string) => void;
  diaVencimento: string;
  setDiaVencimento: (v: string) => void;
  limite: string;
  setLimite: (v: string) => void;
  contaPagamentoId: string;
  setContaPagamentoId: (v: string) => void;
  onSave: () => void;
}

export function CartaoFormDialog({
  open,
  onOpenChange,
  onAddClick,
  showTrigger = true,
  selectedCartao,
  contas,
  nome,
  setNome,
  tipoCartao,
  setTipoCartao,
  diaFechamento,
  setDiaFechamento,
  diaVencimento,
  setDiaVencimento,
  limite,
  setLimite,
  contaPagamentoId,
  setContaPagamentoId,
  onSave,
}: CartaoFormDialogProps) {
  return (
    <>
      {showTrigger && (
        <Button
          variant="ghost"
          className="h-6 w-6"
          onClick={onAddClick}
          aria-label="Adicionar cartão"
          data-tour="onb-novo-cartao"
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      )}
      <FormDialog
        open={open}
        onOpenChange={onOpenChange}
        title={selectedCartao ? "Editar cartão" : "Adicionar cartão"}
        description="Configure as datas do seu cartão para melhor controle financeiro"
        size="md"
        onSubmit={onSave}
        submitLabel={selectedCartao ? "Atualizar cartão" : "Salvar cartão"}
      >
        <div className="space-y-4">
          <p className="text-sm font-semibold text-ink">O cartão</p>
          <div className="space-y-1.5">
            <Label>Qual o tipo do cartão?</Label>
            <EscolhaChips
              ariaLabel="Qual o tipo do cartão?"
              opcoes={[
                { value: "credito", label: "Crédito" },
                { value: "debito", label: "Débito" },
              ]}
              value={tipoCartao}
              onChange={(v) => setTipoCartao(v as "credito" | "debito")}
            />
          </div>
          <div className="space-y-1.5">
            <Label>
              Nome do Cartão <span className="text-destructive">*</span>
            </Label>
            <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Nubank Platinum" />
          </div>
          <p className="text-sm font-semibold text-ink">Fatura</p>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>
                Dia de Fechamento <span className="text-destructive">*</span>
              </Label>
              <Input
                type="number"
                min="1"
                max="31"
                value={diaFechamento}
                onChange={(e) => setDiaFechamento(e.target.value)}
                placeholder="10"
              />
            </div>
            <div className="space-y-1.5">
              <Label>
                Dia de Vencimento <span className="text-destructive">*</span>
              </Label>
              <Input
                type="number"
                min="1"
                max="31"
                value={diaVencimento}
                onChange={(e) => setDiaVencimento(e.target.value)}
                placeholder="20"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Limite (R$)</Label>
            <Input
              type="text"
              value={limite}
              onChange={(e) => setLimite(formatCurrencyInput(e.target.value))}
              placeholder="R$ 10.000,00"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Conta para Pagamento de Faturas</Label>
            <Select value={contaPagamentoId} onValueChange={setContaPagamentoId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione a conta (opcional)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Nenhuma</SelectItem>
                {contas.map((conta) => (
                  <SelectItem key={conta.id} value={conta.id}>
                    {conta.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Conta padrão usada ao pagar faturas deste cartão</p>
          </div>
        </div>
      </FormDialog>
    </>
  );
}
