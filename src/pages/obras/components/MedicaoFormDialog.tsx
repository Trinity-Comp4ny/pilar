import { useMemo, useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { FormDialog } from "@/components/FormDialog";
import { CampoCriavel } from "@/components/forms/CampoCriavel";
import { MoneyInput } from "@/components/forms/MoneyInput";
import { NumberInput } from "@/components/forms/NumberInput";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCadastroRapido } from "@/hooks/useCadastroRapido";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatValorToInput, parseCurrencyString } from "@/lib/currencyUtils";
import { getSafeErrorMessage } from "@/lib/safeError";
import type { LinhaOrcado } from "@/lib/orcadoRealizado";
import { useSalvarMedicao } from "@/pages/obras/hooks/useMedicoesEmpreiteiro";
import {
  chaveDoServico,
  conferirMedicao,
  lerQuantidade,
  servicosDoDiario,
  type MedicaoEmpreiteiro,
  type MedidoNoDiario,
} from "@/pages/obras/lib/medicaoEmpreiteiro";
import { ConferenciaMedicao } from "./ConferenciaMedicao";

const SEM_FRENTE = "__none__";

interface Props {
  onClose: () => void;
  obraId: string;
  medicao: MedicaoEmpreiteiro | null;
  todas: MedicaoEmpreiteiro[];
  diario: MedidoNoDiario[];
  fornecedores: { id: string; nome: string }[];
  etapas: LinhaOrcado[];
}

/** O que o empreiteiro cobrou. Não gasta nada: a despesa só nasce na aprovação (SPEC 218). */
export function MedicaoFormDialog({ onClose, obraId, medicao, todas, diario, fornecedores, etapas }: Props) {
  const formatCurrency = useMoneyMask();
  const criarFornecedor = useCadastroRapido("fornecedor");
  const salvar = useSalvarMedicao(obraId);

  const [fornecedorId, setFornecedorId] = useState(medicao?.fornecedor_id ?? "");
  const [servico, setServico] = useState(medicao?.servico ?? "");
  const [unidade, setUnidade] = useState(medicao?.unidade ?? "");
  const [quantidade, setQuantidade] = useState(medicao ? String(medicao.quantidade_cobrada).replace(".", ",") : "");
  const [valor, setValor] = useState(medicao ? formatValorToInput(Number(medicao.valor_unitario)) : "");
  const [medidoAte, setMedidoAte] = useState(medicao?.medido_ate ?? format(new Date(), "yyyy-MM-dd"));
  const [frenteId, setFrenteId] = useState(medicao?.obra_frente_id ?? SEM_FRENTE);
  const [tentou, setTentou] = useState(false);

  // O valor da opção é o próprio serviço; a unidade distingue "Forro (m²)" de "Forro (m)".
  const servicos = useMemo(() => {
    const lista = servicosDoDiario(diario);
    if (
      medicao &&
      !lista.some((s) => chaveDoServico(s.servico, s.unidade) === chaveDoServico(medicao.servico, medicao.unidade))
    )
      lista.push({ servico: medicao.servico, unidade: medicao.unidade });
    return lista.map((s) => ({ ...s, id: chaveDoServico(s.servico, s.unidade), nome: `${s.servico} (${s.unidade})` }));
  }, [diario, medicao]);
  const [servicoId, setServicoId] = useState(medicao ? chaveDoServico(medicao.servico, medicao.unidade) : "");
  const escolherServico = (id: string) => {
    setServicoId(id);
    const opcao = servicos.find((s) => s.id === id);
    setServico(opcao?.servico ?? id);
    if (opcao) setUnidade(opcao.unidade);
  };

  const qtd = lerQuantidade(quantidade);
  const unitario = parseCurrencyString(valor);
  const completo =
    !!fornecedorId && !!servico.trim() && !!unidade.trim() && !!medidoAte && qtd !== null && unitario > 0;
  const temServico = !!servico.trim() && !!unidade.trim() && qtd !== null;
  const conferencia = temServico
    ? conferirMedicao(
        { id: medicao?.id, servico, unidade, medido_ate: medidoAte, quantidade_cobrada: qtd },
        diario,
        todas
      )
    : null;

  const enviar = async () => {
    setTentou(true);
    if (!completo) return;
    try {
      await salvar.mutateAsync({
        id: medicao?.id,
        fornecedor_id: fornecedorId,
        obra_frente_id: frenteId === SEM_FRENTE ? null : frenteId,
        servico: servico.trim(),
        unidade: unidade.trim(),
        medido_ate: medidoAte,
        quantidade_cobrada: qtd,
        valor_unitario: unitario,
      });
      toast.success(medicao ? "Medição atualizada" : "Medição registrada");
      onClose();
    } catch (e) {
      toast.error("Não foi possível salvar a medição", { description: getSafeErrorMessage(e, "Tente de novo.") });
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={medicao ? "Editar medição" : "Nova medição de empreiteiro"}
      description="Registre o que ele cobrou. A despesa só entra na conta da obra quando você aprovar."
      onSubmit={() => void enviar()}
      isPending={salvar.isPending}
      submitLabel={medicao ? "Salvar" : "Registrar"}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label>Empreiteiro</Label>
          <CampoCriavel
            ariaLabel="Empreiteiro"
            comoNovo="fornecedor"
            value={fornecedorId}
            onChange={setFornecedorId}
            opcoes={fornecedores}
            criar={criarFornecedor}
            invalido={tentou && !fornecedorId}
          />
        </div>
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <div className="min-w-0 space-y-1.5">
            <Label>Serviço</Label>
            <CampoCriavel
              ariaLabel="Serviço"
              comoNovo="serviço"
              value={servicoId}
              onChange={escolherServico}
              opcoes={servicos}
              criar={async (nome) => nome}
              placeholder="Do diário ou outro"
              invalido={tentou && !servico.trim()}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="med-un">Unidade</Label>
            <Input
              id="med-un"
              value={unidade}
              onChange={(e) => setUnidade(e.target.value)}
              placeholder="m²"
              maxLength={20}
              aria-invalid={tentou && !unidade.trim()}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="med-qtd">Quantidade cobrada</Label>
            <NumberInput
              id="med-qtd"
              allowDecimal
              value={quantidade}
              onChange={setQuantidade}
              aria-invalid={tentou && qtd === null}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="med-valor">Valor por unidade</Label>
            <MoneyInput id="med-valor" value={valor} onChange={setValor} aria-invalid={tentou && !(unitario > 0)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="med-ate">Medido até</Label>
            <DatePicker id="med-ate" value={medidoAte} onChange={setMedidoAte} />
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label>Etapa da obra</Label>
            <Select value={frenteId} onValueChange={setFrenteId}>
              <SelectTrigger aria-label="Etapa da obra">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SEM_FRENTE}>Sem etapa</SelectItem>
                {etapas.map((f) => (
                  <SelectItem key={f.no.id} value={f.no.id}>
                    {f.caminho}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        {tentou && !completo && (
          <p role="alert" className="text-sm text-danger-strong">
            Preencha empreiteiro, serviço, unidade, quantidade e valor.
          </p>
        )}
        {temServico && (
          <ConferenciaMedicao conferencia={conferencia} cobrada={qtd} unidade={unidade} medidoAte={medidoAte} />
        )}
        {qtd !== null && unitario > 0 && (
          <p className="flex justify-between text-sm text-ink">
            <span>Total cobrado</span>
            <span className="font-medium tabular-nums">{formatCurrency(qtd * unitario)}</span>
          </p>
        )}
      </div>
    </FormDialog>
  );
}
