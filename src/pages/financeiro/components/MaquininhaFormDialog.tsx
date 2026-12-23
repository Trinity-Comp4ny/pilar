import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { FormDialog } from "@/components/FormDialog";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { FaixasTaxa } from "@/components/forms/FaixasTaxa";
import { NumberInput } from "@/components/forms/NumberInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Maquininha } from "@/lib/maquininha";
import { meioParaRascunho, rascunhosParaMeios, validarRascunhos } from "@/lib/meiosRecebimentoForm";
import { useSalvarMaquininha, useTaxasDaProposta } from "../hooks/useMaquininhasMutations";
import type { ContaItem } from "../hooks/useContasCartoes";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null cadastra uma nova. */
  maquininha: Maquininha | null;
  contas: ContaItem[];
}

type Rascunho = ReturnType<typeof paraRascunho>;

const SEM_TAXA = { "1": 0 };

const paraRascunho = (m: Maquininha | null) => {
  const meio = meioParaRascunho({
    id: m?.id ?? "nova",
    nome: m?.nome ?? "",
    taxa_pct: m?.taxa_debito ?? 0,
    faixas: m?.taxas_credito ?? SEM_TAXA,
  });
  return {
    meio,
    contaId: m?.conta_id ?? "",
    diasDebito: String(m?.dias_debito ?? 1),
    diasCredito: String(m?.dias_credito ?? 30),
    recebimento: m?.recebimento ?? ("mes_a_mes" as Maquininha["recebimento"]),
  };
};

const dias = (s: string) => (s.trim() === "" ? NaN : Number(s));
const prazoValido = (s: string) => Number.isInteger(dias(s)) && dias(s) >= 0 && dias(s) <= 60;

function problema(r: Rascunho): string | null {
  if (!r.meio.nome.trim()) return "Dê um nome para a maquininha.";
  if (!r.contaId) return "Escolha a conta em que o dinheiro cai.";
  if (!prazoValido(r.diasDebito) || !prazoValido(r.diasCredito)) return "O prazo vai de 0 a 60 dias.";
  return validarRascunhos([r.meio]);
}

/** Cadastro da maquininha (SPEC 212): onde o dinheiro cai, quanto ela cobra e quando deposita. */
export function MaquininhaFormDialog({ open, onOpenChange, maquininha, contas }: Props) {
  const [r, setR] = useState<Rascunho>(() => paraRascunho(maquininha));
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useSalvarMaquininha();
  const { data: taxasDaProposta } = useTaxasDaProposta(open && !maquininha);
  const mudar = (patch: Partial<Rascunho>) => setR((atual) => ({ ...atual, ...patch }));
  const mudarMeio = (patch: Partial<Rascunho["meio"]>) =>
    setR((atual) => ({ ...atual, meio: { ...atual.meio, ...patch } }));

  useEffect(() => {
    if (!open) return;
    const novo = paraRascunho(maquininha);
    if (!maquininha && contas.length === 1) novo.contaId = contas[0].id;
    setR(novo);
    setErro(null);
    // Só ao abrir: a lista de contas recarrega sozinha e não pode apagar o que foi digitado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, maquininha]);

  // As taxas do cartão já digitadas em Propostas entram prontas, se ninguém mexeu nelas ainda.
  useEffect(() => {
    if (!open || maquininha || !taxasDaProposta) return;
    setR((atual) => {
      const intocada = atual.meio.faixas.length === 1 && !atual.meio.faixas[0].taxa;
      if (!intocada) return atual;
      const { faixas } = meioParaRascunho({ id: "", nome: "", taxa_pct: 0, faixas: taxasDaProposta });
      return { ...atual, meio: { ...atual.meio, faixas } };
    });
  }, [open, maquininha, taxasDaProposta]);

  const enviar = () => {
    const p = problema(r);
    setErro(p);
    if (p) return;
    const [meio] = rascunhosParaMeios([r.meio]);
    salvar.mutate(
      {
        id: maquininha?.id ?? null,
        dados: {
          nome: meio.nome,
          conta_id: r.contaId,
          taxa_debito: meio.taxa_pct,
          dias_debito: dias(r.diasDebito),
          taxas_credito: meio.faixas ?? SEM_TAXA,
          dias_credito: dias(r.diasCredito),
          recebimento: r.recebimento,
        },
      },
      { onSuccess: () => onOpenChange(false) }
    );
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={maquininha ? "Editar maquininha" : "Adicionar maquininha"}
      description="As taxas estão no aplicativo ou no contrato da sua maquininha. Mudar aqui não altera vendas já lançadas."
      size="md"
      onSubmit={enviar}
      submitLabel={maquininha ? "Atualizar maquininha" : "Salvar maquininha"}
      isPending={salvar.isPending}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="maquininha-nome">
            Nome <span className="text-destructive">*</span>
          </Label>
          <Input
            id="maquininha-nome"
            maxLength={80}
            value={r.meio.nome}
            onChange={(e) => mudarMeio({ nome: e.target.value })}
            placeholder="Ex.: Maquininha do escritório"
          />
        </div>
        <div className="space-y-1.5">
          <Label>
            Conta em que o dinheiro cai <span className="text-destructive">*</span>
          </Label>
          <Select value={r.contaId} onValueChange={(contaId) => mudar({ contaId })}>
            <SelectTrigger aria-label="Conta em que o dinheiro cai">
              <SelectValue placeholder="Selecione a conta" />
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

        <p className="text-sm font-semibold text-ink">Débito</p>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="taxa-debito">Taxa do débito (%)</Label>
            <NumberInput
              id="taxa-debito"
              allowDecimal
              min={0}
              max={99.9}
              suffix="%"
              value={r.meio.taxa}
              onChange={(taxa) => mudarMeio({ taxa })}
            />
          </div>
          <Prazo id="dias-debito" value={r.diasDebito} onChange={(diasDebito) => mudar({ diasDebito })} />
        </div>

        <p className="text-sm font-semibold text-ink">Crédito</p>
        <div className="space-y-3">
          <FaixasTaxa value={r.meio.faixas} onChange={(faixas) => mudarMeio({ faixas })} />
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => mudarMeio({ faixas: [...r.meio.faixas, { parcelas: "", taxa: "" }] })}
          >
            <Plus className="mr-1 h-4 w-4" />
            Taxa para mais parcelas
          </Button>
        </div>
        <Prazo id="dias-credito" value={r.diasCredito} onChange={(diasCredito) => mudar({ diasCredito })} />
        <div className="space-y-1.5">
          <Label>Na venda parcelada, como você recebe?</Label>
          <EscolhaChips
            ariaLabel="Na venda parcelada, como você recebe?"
            opcoes={[
              { value: "mes_a_mes", label: "Mês a mês" },
              { value: "de_uma_vez", label: "Tudo de uma vez" },
            ]}
            value={r.recebimento}
            onChange={(v) => mudar({ recebimento: v as Maquininha["recebimento"] })}
          />
        </div>

        {erro && (
          <p role="alert" className="text-xs text-danger-strong">
            {erro}
          </p>
        )}
      </div>
    </FormDialog>
  );
}

function Prazo({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Cai na conta em</Label>
      <NumberInput id={id} min={0} max={60} suffix="dias" value={value} onChange={onChange} />
    </div>
  );
}
