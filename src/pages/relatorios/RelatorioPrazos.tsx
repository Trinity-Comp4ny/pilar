import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarClock, Download } from "lucide-react";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { KPICard } from "@/components/KPICard";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ViewSwitcher, type ViewOption } from "@/components/ViewSwitcher";
import { formatDateLocal } from "@/lib/businessDays";
import { baixarCsv } from "@/lib/planilha";
import { montarPrazos, prazosEmCsv, textoDoAtraso, textoDoDesvio, type AgruparPor, type LinhaPrazo } from "./prazos";
import { useRelatorioPrazos } from "./useRelatorioPrazos";

const VISOES: ViewOption<AgruparPor>[] = [
  { value: "disciplina", label: "Disciplina" },
  { value: "projeto", label: "Projeto" },
  { value: "responsavel", label: "Responsável" },
];

/** Prazo combinado contra o real e revisões além do contrato (SPEC 209). */
export default function RelatorioPrazos({ de, ate }: { de?: Date; ate?: Date }) {
  const navigate = useNavigate();
  const consulta = useRelatorioPrazos();
  const [por, setPor] = useState<AgruparPor>("disciplina");
  const inicio = de && formatDateLocal(de);
  const fim = ate && formatDateLocal(ate);
  const { linhas, total, semLimite } = useMemo(
    () => montarPrazos(consulta.data ?? [], por, { de: inicio, ate: fim }),
    [consulta.data, por, inicio, fim]
  );
  const titulo = VISOES.find((v) => v.value === por)?.label ?? "";

  if (consulta.isPending) return <Esqueleto forma="tabela" linhas={6} label="Calculando os prazos" />;

  if (!consulta.isError && linhas.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={CalendarClock}
          title="Nada concluído neste período"
          description="O relatório usa a data combinada e a de conclusão de cada disciplina, e as revisões registradas. Escolha um período maior ou conclua disciplinas nos projetos."
        />
      </Card>
    );
  }

  const colunas: ColumnDef<LinhaPrazo>[] = [
    {
      key: "rotulo",
      header: titulo,
      mobile: "title",
      getSortValue: (l) => l.rotulo,
      cell: (l) => <span className="font-medium">{l.rotulo}</span>,
    },
    {
      key: "noPrazo",
      header: "No prazo",
      align: "end",
      getSortValue: (l) => (l.concluidas ? l.noPrazo / l.concluidas : -1),
      mobile: "subtitle",
      cell: (l) => (
        <span>
          {l.concluidas ? `${l.noPrazo} de ${l.concluidas}` : "–"}
          <span className="md:hidden"> no prazo</span>
        </span>
      ),
    },
    {
      key: "atraso",
      header: "Atraso médio",
      align: "end",
      getSortValue: (l) => l.atrasoMedio ?? 0,
      cell: (l) => textoDoAtraso(l.atrasoMedio),
    },
    {
      key: "desvio",
      header: "Real x combinado",
      align: "end",
      mobile: "trailing",
      getSortValue: (l) => l.desvio ?? -Infinity,
      cell: (l) => textoDoDesvio(l.desvio),
    },
    { key: "revisoes", header: "Revisões", align: "end", getSortValue: (l) => l.revisoes, cell: (l) => l.revisoes },
    { key: "alem", header: "Além do contrato", align: "end", getSortValue: (l) => l.alem, cell: (l) => l.alem },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KPICard
          label="Entregues no prazo"
          value={total.concluidas ? `${total.noPrazo} de ${total.concluidas}` : "–"}
          subtitle="disciplinas concluídas"
        />
        <KPICard label="Atraso médio" value={textoDoAtraso(total.atrasoMedio)} subtitle="só das que atrasaram" />
        <KPICard label="Prazo real x combinado" value={textoDoDesvio(total.desvio)} subtitle="do início à conclusão" />
        <KPICard
          label="Revisões além do contrato"
          value={String(total.alem)}
          subtitle={total.alem ? `${total.alemDoCliente} a pedido do cliente` : `${total.revisoes} no período`}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ViewSwitcher options={VISOES} value={por} onChange={setPor} ariaLabel="Agrupar por" />
        <Button
          variant="outline"
          size="sm"
          disabled={linhas.length === 0}
          onClick={() => baixarCsv(`prazos-e-revisoes-por-${por}.csv`, prazosEmCsv(titulo, linhas))}
        >
          <Download className="h-4 w-4" aria-hidden />
          Exportar CSV
        </Button>
      </div>
      <Card className="overflow-hidden max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <DataTable
          columns={colunas}
          data={{ rows: linhas, isPending: false, error: consulta.error }}
          rowKey={(l) => l.chave}
          rowLabel={por === "projeto" ? (l) => `Abrir ${l.rotulo}` : undefined}
          onRowClick={por === "projeto" ? (l) => navigate(`/projetos/${l.chave}`) : undefined}
        />
      </Card>
      <p className="text-xs text-muted-foreground">
        O prazo conta da data combinada até a conclusão, em dias corridos.
        {semLimite > 0 &&
          ` ${semLimite === 1 ? "1 disciplina com revisão não tem" : `${semLimite} disciplinas com revisão não têm`} o limite do contrato informado e não entra${semLimite === 1 ? "" : "m"} em "além do contrato".`}
      </p>
    </div>
  );
}
