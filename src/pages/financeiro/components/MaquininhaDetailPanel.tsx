import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Maquininha } from "@/lib/maquininha";
import type { ContaItem } from "../hooks/useContasCartoes";
import { taxasEmTexto } from "../lib/taxasEmTexto";

const prazo = (dias: number) => (dias === 0 ? "no mesmo dia" : dias === 1 ? "em 1 dia" : `em ${dias} dias`);

/** Tudo da maquininha num lugar só: onde cai, quanto cobra e quando deposita. */
export function MaquininhaDetailPanel({
  maquininha: m,
  contas,
  canEdit,
  onEdit,
  onDelete,
}: {
  maquininha: Maquininha;
  contas: ContaItem[];
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const conta = contas.find((c) => c.id === m.conta_id)?.nome;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{m.nome}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {conta ? `O dinheiro cai em ${conta}` : "Sem conta. Edite e escolha onde o dinheiro cai."}
          </p>
        </div>
        {canEdit && (
          <div className="flex gap-2">
            <Button variant="outline" className="h-9 text-sm" onClick={onEdit}>
              <Pencil className="mr-1.5 h-4 w-4" /> Editar
            </Button>
            <Button
              variant="outline"
              className="h-9 text-sm text-destructive hover:text-destructive"
              onClick={onDelete}
            >
              <Trash2 className="mr-1.5 h-4 w-4" /> Excluir
            </Button>
          </div>
        )}
      </div>

      <dl className="divide-y rounded-lg border text-sm">
        <Linha
          rotulo="Débito"
          valor={taxasEmTexto({ "1": m.taxa_debito })[0].taxa}
          apoio={`Cai ${prazo(m.dias_debito)}`}
        />
        {taxasEmTexto(m.taxas_credito).map(({ faixa, taxa }) => (
          <Linha key={faixa} rotulo={`Crédito ${faixa}`} valor={taxa} />
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">
        {m.recebimento === "mes_a_mes"
          ? `No crédito, a 1ª parcela cai ${prazo(m.dias_credito)} e as outras a cada 30 dias.`
          : `No crédito, a venda inteira cai ${prazo(m.dias_credito)}, mesmo parcelada.`}
      </p>
    </div>
  );
}

function Linha({ rotulo, valor, apoio }: { rotulo: string; valor: string; apoio?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-4 py-3">
      <dt>
        {rotulo}
        {apoio && <span className="block text-xs text-muted-foreground">{apoio}</span>}
      </dt>
      <dd className="font-medium tabular-nums">{valor}</dd>
    </div>
  );
}
