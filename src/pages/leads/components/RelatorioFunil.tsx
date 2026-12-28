import { useMemo, useState } from "react";
import { Download, UserPlus } from "lucide-react";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { KPICard } from "@/components/KPICard";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ViewSwitcher, type ViewOption } from "@/components/ViewSwitcher";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { usePermissions } from "@/hooks/usePermissions";
import { baixarCsv, emCsv } from "@/lib/planilha";
import { useFunil } from "../hooks/useFunil";
import { useLeadEtapas } from "../hooks/useLeadEtapas";
import { conversao, montarFunil, type AgruparFunil, type LinhaFunil } from "../lib/funil";

const VISOES: ViewOption<AgruparFunil>[] = [
  { value: "etapa", label: "Etapa" },
  { value: "origem", label: "Origem" },
  { value: "motivo", label: "Motivo da perda" },
];

const pct = (v: number | null) => (v === null ? "–" : `${v}%`);

/** Leads que chegaram no período: onde estão, de onde vieram e por que se perderam. */
export default function RelatorioFunil({ de, ate }: { de?: Date; ate?: Date }) {
  const dinheiro = useMoneyMask();
  // Sem acesso ao financeiro o banco devolve o valor vazio: a coluna sairia toda zerada.
  const comValor = usePermissions().can("financeiro");
  const consulta = useFunil(de, ate);
  const { data: etapas } = useLeadEtapas();
  const [por, setPor] = useState<AgruparFunil>("etapa");
  const { linhas, total } = useMemo(
    () => montarFunil(consulta.data ?? [], por, etapas ?? []),
    [consulta.data, por, etapas]
  );
  const titulo = VISOES.find((v) => v.value === por)?.label ?? "";
  const comDesfecho = por === "origem";

  if (consulta.isPending) return <Esqueleto forma="tabela" linhas={6} label="Somando os leads" />;

  if (!consulta.isError && total.leads === 0) {
    return (
      <Card>
        <EmptyState
          icon={UserPlus}
          title="Nenhum lead chegou neste período"
          description="O relatório conta cada lead pela data em que foi criado. Escolha um período maior."
        />
      </Card>
    );
  }

  const colunas: ColumnDef<LinhaFunil>[] = [
    {
      key: "rotulo",
      header: titulo,
      mobile: "title",
      getSortValue: por === "etapa" ? undefined : (l) => l.rotulo,
      cell: (l) => <span className="font-medium">{l.rotulo}</span>,
    },
    {
      key: "leads",
      header: "Leads",
      align: "end",
      mobile: "trailing",
      getSortValue: (l) => l.leads,
      cell: (l) => l.leads,
    },
    { key: "ganhos", header: "Ganhos", align: "end", getSortValue: (l) => l.ganhos, cell: (l) => l.ganhos },
    { key: "perdidos", header: "Perdidos", align: "end", getSortValue: (l) => l.perdidos, cell: (l) => l.perdidos },
    {
      key: "conversao",
      header: "Conversão",
      align: "end",
      getSortValue: (l) => conversao(l) ?? -1,
      cell: (l) => pct(conversao(l)),
    },
    {
      key: "valor",
      header: "Valor estimado",
      align: "end",
      mobile: "subtitle",
      getSortValue: (l) => l.valor,
      cell: (l) => dinheiro(l.valor),
    },
  ];

  const exportar = () =>
    baixarCsv(
      `funil-por-${por}.csv`,
      emCsv([
        [titulo, "Leads", "Ganhos", "Perdidos", "Conversão (%)", ...(comValor ? ["Valor estimado"] : [])],
        ...linhas.map((l) => [
          l.rotulo,
          l.leads,
          l.ganhos,
          l.perdidos,
          conversao(l) ?? "",
          ...(comValor ? [l.valor.toFixed(2).replace(".", ",")] : []),
        ]),
      ])
    );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KPICard label="Leads no período" value={String(total.leads)} subtitle="pela data em que chegaram" />
        <KPICard label="Ganhos" value={String(total.ganhos)} subtitle="viraram cliente" />
        <KPICard label="Perdidos" value={String(total.perdidos)} subtitle="não fecharam" />
        <KPICard label="Conversão" value={pct(conversao(total))} subtitle="ganhos entre os que tiveram desfecho" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ViewSwitcher options={VISOES} value={por} onChange={setPor} ariaLabel="Agrupar por" />
        <Button variant="outline" size="sm" disabled={linhas.length === 0} onClick={exportar}>
          <Download className="h-4 w-4" aria-hidden />
          Exportar CSV
        </Button>
      </div>
      <Card className="overflow-hidden max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <DataTable
          columns={colunas}
          columnVisibility={{ ganhos: comDesfecho, perdidos: comDesfecho, conversao: comDesfecho, valor: comValor }}
          data={{ rows: linhas, isPending: false, error: consulta.error }}
          rowKey={(l) => l.chave}
          emptyMessage="Nenhum lead perdido neste período."
        />
      </Card>
    </div>
  );
}
