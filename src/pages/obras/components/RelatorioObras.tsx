import { useNavigate } from "react-router-dom";
import { Download, HardHat } from "lucide-react";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { KPICard } from "@/components/KPICard";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { usePermissions } from "@/hooks/usePermissions";
import { formatDate } from "@/lib/format";
import { baixarCsv, emCsv } from "@/lib/planilha";
import { statusLabel } from "@/lib/status";
import { cn } from "@/lib/utils";
import { useObras, type ObraResumo } from "../hooks/useObras";
import { useResumoCustoObras } from "../hooks/useResumoCustoObras";
import { situacaoPrazo } from "../lib/resumoExecutivo";
import { lerCusto, type ResumoCusto } from "../lib/semaforoCusto";

interface Props {
  obras: ObraResumo[];
  isPending: boolean;
  error: Error | null;
  /** Orçado e gasto de cada obra. Ausente para quem não vê a conta da obra. */
  custos?: Map<string, ResumoCusto>;
  comCusto: boolean;
}

const COR_SEMAFORO = { verde: "text-ink", amarelo: "text-warning-strong", vermelho: "text-danger-strong" };

const textoDoPrazo = (obra: ObraResumo, hoje: Date) => {
  const prazo = situacaoPrazo(obra.data_fim_prevista, obra.avanco, hoje);
  if (!prazo || obra.status === "concluida") return null;
  const dias = Math.abs(prazo.dias);
  const texto = `${dias} ${dias === 1 ? "dia" : "dias"}`;
  return prazo.atrasada ? `${texto} de atraso` : prazo.dias < 0 ? null : `faltam ${texto}`;
};

/** Avanço, prazo e, para quem vê a conta da obra, gasto contra orçado de todas as obras. */
export default function RelatorioObras() {
  const { can } = usePermissions();
  const comCusto = can("obras_conta") && can("financeiro");
  const { data: obras = [], isPending, error } = useObras();
  return comCusto ? (
    <ComCusto obras={obras} isPending={isPending} error={error} />
  ) : (
    <Tabela obras={obras} isPending={isPending} error={error} comCusto={false} />
  );
}

/** Separado para a consulta de custo nem sair para quem não pode vê-la. */
function ComCusto(props: Pick<Props, "obras" | "isPending" | "error">) {
  const custos = useResumoCustoObras();
  return (
    <Tabela
      {...props}
      isPending={props.isPending || custos.isPending}
      error={props.error ?? custos.error}
      custos={custos.data}
      comCusto
    />
  );
}

function Tabela({ obras, isPending, error, custos, comCusto }: Props) {
  const navigate = useNavigate();
  const dinheiro = useMoneyMask();
  const hoje = new Date();

  if (isPending) return <Esqueleto forma="tabela" linhas={6} label="Lendo as obras" />;
  if (!error && obras.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={HardHat}
          title="Nenhuma obra ainda"
          description="Cadastre uma obra para acompanhar aqui o avanço e o prazo de todas."
        />
      </Card>
    );
  }

  const emAndamento = obras.filter((o) => o.status === "em_andamento");
  const atrasadas = obras.filter(
    (o) => o.status !== "concluida" && situacaoPrazo(o.data_fim_prevista, o.avanco, hoje)?.atrasada
  );
  const avancoMedio = emAndamento.length
    ? Math.round(emAndamento.reduce((s, o) => s + o.avanco, 0) / emAndamento.length)
    : null;
  const custo = (o: ObraResumo) => custos?.get(o.id);
  const gastoTotal = obras.reduce((s, o) => s + (custo(o)?.realizado ?? 0), 0);
  const orcadoTotal = obras.reduce((s, o) => s + (custo(o)?.previsto ?? 0), 0);

  const colunas: ColumnDef<ObraResumo>[] = [
    {
      key: "obra",
      header: "Obra",
      mobile: "title",
      getSortValue: (o) => o.nome,
      cell: (o) => <span className="font-medium">{o.nome}</span>,
    },
    {
      key: "status",
      header: "Situação",
      mobile: "badge",
      getSortValue: (o) => statusLabel("obra", o.status),
      cell: (o) => <StatusBadge domain="obra" status={o.status} />,
    },
    {
      key: "avanco",
      header: "Avanço",
      align: "end",
      mobile: "trailing",
      className: "tabular-nums",
      getSortValue: (o) => o.avanco,
      cell: (o) => `${o.avanco}%`,
    },
    {
      key: "entrega",
      header: "Entrega prevista",
      mobile: "subtitle",
      getSortValue: (o) => o.data_fim_prevista ?? "9999-12-31",
      cell: (o) => {
        const prazo = textoDoPrazo(o, hoje);
        return (
          <span>
            {o.data_fim_prevista ? formatDate(o.data_fim_prevista) : "Sem data"}
            {prazo && (
              <span
                className={cn("ml-1.5 text-xs", atrasadas.includes(o) ? "text-danger-strong" : "text-muted-foreground")}
              >
                {prazo}
              </span>
            )}
          </span>
        );
      },
    },
    ...(comCusto
      ? ([
          {
            key: "orcado",
            header: "Orçado",
            align: "end",
            getSortValue: (o) => custo(o)?.previsto ?? 0,
            cell: (o) => (custo(o)?.previsto ? dinheiro(custo(o)!.previsto) : "–"),
          },
          {
            key: "gasto",
            header: "Gasto",
            align: "end",
            getSortValue: (o) => custo(o)?.realizado ?? 0,
            cell: (o) => dinheiro(custo(o)?.realizado ?? 0),
          },
          {
            key: "gastoPct",
            header: "Gasto do orçado",
            align: "end",
            getSortValue: (o) => lerCusto(custo(o), o.avanco)?.gastoPct ?? -1,
            cell: (o) => {
              const leitura = lerCusto(custo(o), o.avanco);
              return leitura ? (
                <span className={cn("tabular-nums", COR_SEMAFORO[leitura.semaforo])}>{leitura.gastoPct}%</span>
              ) : (
                "–"
              );
            },
          },
        ] satisfies ColumnDef<ObraResumo>[])
      : []),
  ];

  const decimal = (v: number) => v.toFixed(2).replace(".", ",");
  const exportar = () =>
    baixarCsv(
      "avanco-das-obras.csv",
      emCsv([
        ["Obra", "Situação", "Avanço (%)", "Entrega prevista", "Prazo", ...(comCusto ? ["Orçado", "Gasto"] : [])],
        ...obras.map((o) => [
          o.nome,
          statusLabel("obra", o.status),
          o.avanco,
          o.data_fim_prevista ? formatDate(o.data_fim_prevista) : "",
          textoDoPrazo(o, hoje) ?? "",
          ...(comCusto ? [decimal(custo(o)?.previsto ?? 0), decimal(custo(o)?.realizado ?? 0)] : []),
        ]),
      ])
    );

  return (
    <div className="space-y-4">
      <div className={cn("grid grid-cols-2 gap-3", comCusto ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
        <KPICard label="Em andamento" value={String(emAndamento.length)} subtitle={`de ${obras.length} no total`} />
        <KPICard
          label="Avanço médio"
          value={avancoMedio === null ? "–" : `${avancoMedio}%`}
          subtitle="das obras em andamento"
        />
        <KPICard label="Passaram da entrega" value={String(atrasadas.length)} subtitle="ainda não concluídas" />
        {comCusto && (
          <KPICard label="Gasto até agora" value={dinheiro(gastoTotal)} subtitle={`${dinheiro(orcadoTotal)} orçado`} />
        )}
      </div>
      <div className="flex justify-end">
        <Button variant="outline" size="sm" disabled={obras.length === 0} onClick={exportar}>
          <Download className="h-4 w-4" aria-hidden />
          Exportar CSV
        </Button>
      </div>
      <Card className="overflow-hidden max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <DataTable
          columns={colunas}
          data={{ rows: obras, isPending: false, error }}
          rowKey={(o) => o.id}
          rowLabel={(o) => `Abrir ${o.nome}`}
          onRowClick={(o) => navigate(`/obras/${o.id}`)}
        />
      </Card>
      {comCusto && (
        <p className="text-xs text-muted-foreground">
          O gasto fica em destaque quando anda bem mais rápido que o avanço da obra.
        </p>
      )}
    </div>
  );
}
