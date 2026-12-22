import { Trash2 } from "lucide-react";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { RowActions } from "@/components/data/RowActions";
import { Badge } from "@/components/ui/badge";
import { PROPOSTA_STATUS_CONFIG, type Proposta } from "@/hooks/usePropostas";
import { useMoneyMask } from "@/hooks/useMoneyMask";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { clienteViu, proximoPasso, statusDaProposta, type VersaoVista } from "../lib/listaPropostas";

interface Props {
  propostas: Proposta[];
  versoes: VersaoVista[];
  hoje: string;
  onAbrir: (p: Proposta) => void;
  /** Ausente quando o usuário não pode excluir. */
  onExcluir?: (p: Proposta) => void;
}

/** "Vence · 06/12": o ano só polui a coluna do próximo passo. */
const curta = (iso: string) => formatDate(iso).slice(0, 5);

export function TabelaPropostas({ propostas, versoes, hoje, onAbrir, onExcluir }: Props) {
  const formatCurrency = useMoneyMask();

  const passoDe = (p: Proposta) => {
    const passo = proximoPasso(p, hoje);
    return (
      <span className={cn("text-xs", passo.tom === "alerta" && "font-medium text-danger-strong")}>
        {passo.texto}
        {passo.quando && ` · ${curta(passo.quando)}`}
      </span>
    );
  };

  const colunas: ColumnDef<Proposta>[] = [
    {
      key: "titulo",
      mobile: "title",
      header: "Proposta",
      cell: (p) => (
        <>
          <p className="text-sm font-medium">
            <span data-voa={p.id}>{p.titulo}</span>
          </p>
          {p.codigo && <p className="text-xs font-normal text-muted-foreground">{p.codigo}</p>}
        </>
      ),
    },
    {
      key: "cliente",
      header: "Cliente",
      mobile: "subtitle",
      cell: (p) => (
        <>
          {p.cliente_nome || p.lead_nome || "—"}
          {/* No celular não há a coluna: o próximo passo desce para baixo do cliente. */}
          <span className="block md:hidden">{passoDe(p)}</span>
        </>
      ),
    },
    {
      key: "valor",
      mobile: "trailing",
      header: "Valor",
      align: "end",
      className: "text-sm tabular-nums",
      cell: (p) => (p.valor_proposto ? formatCurrency(p.valor_proposto) : "—"),
    },
    {
      key: "status",
      mobile: "badge",
      header: "Status",
      cell: (p) => {
        const status = statusDaProposta(p, hoje);
        const config = PROPOSTA_STATUS_CONFIG[status];
        return <Badge className={cn("text-xs", config?.color)}>{config?.label ?? status}</Badge>;
      },
    },
    {
      key: "viu",
      header: "Cliente viu",
      cell: (p) => (
        <span className="text-xs text-muted-foreground">
          {clienteViu(
            versoes.filter((v) => v.proposta_id === p.id),
            hoje
          )}
        </span>
      ),
    },
    { key: "passo", header: "Próximo passo", cell: passoDe },
    ...(onExcluir
      ? [
          {
            key: "acoes",
            header: <span className="sr-only">Ações</span>,
            align: "end" as const,
            cell: (p: Proposta) => (
              <RowActions
                label={p.titulo}
                actions={[{ label: "Excluir", icon: Trash2, destructive: true, onClick: () => onExcluir(p) }]}
              />
            ),
          },
        ]
      : []),
  ];

  return (
    <DataTable
      columns={colunas}
      data={{ rows: propostas, isPending: false, error: null }}
      rowKey={(p) => p.id}
      onRowClick={onAbrir}
      rowLabel={(p) => `Ver detalhes da proposta ${p.titulo}`}
      maxHeight="100%"
    />
  );
}
