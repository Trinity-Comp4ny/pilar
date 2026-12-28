import { PackageCheck } from "lucide-react";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { PontoStatus } from "@/components/StatusBadge";
import { formatDate } from "@/lib/format";
import { dataLocalIso } from "@/lib/registrosObra";
import { diasDeDiferenca, rotuloAtraso, type Entrega } from "./entregas";

function Diferenca({ entrega, hoje }: { entrega: Entrega; hoje: string }) {
  const dias = diasDeDiferenca(entrega, hoje);
  if (!entrega.entregue_em) {
    return dias > 0 ? (
      <PontoStatus tom="danger">{`atrasada há ${dias} ${dias === 1 ? "dia" : "dias"}`}</PontoStatus>
    ) : (
      <PontoStatus tom="neutral">a caminho</PontoStatus>
    );
  }
  if (dias < 0) {
    return <PontoStatus tom="positive">{`${-dias} ${dias === -1 ? "dia" : "dias"} antes`}</PontoStatus>;
  }
  const { texto, tom } = rotuloAtraso(dias);
  return <PontoStatus tom={tom}>{texto}</PontoStatus>;
}

const colunas = (hoje: string): ColumnDef<Entrega>[] => [
  { key: "pedido", header: "Pedido", mobile: "title", className: "font-medium", cell: (e) => e.descricao },
  { key: "obra", header: "Obra", mobile: "subtitle", cell: (e) => e.obra_nome },
  {
    key: "prometida",
    header: "Prometida",
    className: "whitespace-nowrap tabular-nums",
    cell: (e) => formatDate(e.prometida_em),
  },
  {
    key: "chegou",
    header: "Chegou",
    className: "whitespace-nowrap tabular-nums",
    cell: (e) => (e.entregue_em ? formatDate(e.entregue_em) : "—"),
  },
  { key: "diferenca", header: "Diferença", cell: (e) => <Diferenca entrega={e} hoje={hoje} /> },
];

/** Aba Entregas do fornecedor: o dia combinado ao lado do dia em que chegou (SPEC 216). */
export function EntregasFornecedor({
  entregas,
  carregando,
  erro,
  onAbrirObra,
}: {
  entregas: Entrega[];
  carregando: boolean;
  erro: Error | null;
  onAbrirObra: (obraId: string) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <DataTable
        columns={colunas(dataLocalIso())}
        data={{ rows: entregas, isPending: carregando, error: erro }}
        rowKey={(e) => e.pedido_id}
        onRowClick={(e) => onAbrirObra(e.obra_id)}
        rowLabel={(e) => `Abrir a obra ${e.obra_nome}`}
        emptyState={
          <EmptyState
            icon={PackageCheck}
            title="Nenhuma entrega combinada"
            description="Quando um pedido de compra é confirmado com este fornecedor, a data prometida e a chegada na obra aparecem aqui."
          />
        }
        errorState={
          <EmptyState title="Não foi possível carregar as entregas" description="Atualize a página em instantes." />
        }
      />
    </div>
  );
}
