import { StatusBadge } from "@/components/StatusBadge";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { FilterClear } from "@/components/filters/FilterBar";
import { filterTriggerClass } from "@/components/filters/filterStyles";
import { Button } from "@/components/ui/button";
import { TableCell } from "@/components/ui/table";
import { DataTable, type ColumnDef } from "@/components/data/DataTable";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/EmptyState";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Download, FileBarChart, Columns3, FileSpreadsheet, FileText, FileDown, ChevronDown } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { RelatoriosSummary } from "./RelatoriosSummary";
import { useRelatorioData, parseDDMMYYYY, type ReportRow, type TipoFinanceiro } from "./useRelatorioData";
import { toCurrency, computeReportTotal, generateCSV, generatePDF, generateXLSX } from "./relatorioExport";
import { applyFilters, computeFilterOptions, type ColumnFilters } from "./relatorioFilters";
import { analytics } from "@/lib/analytics";
import { getSafeErrorMessage } from "@/lib/safeError";

// recharts é pesado e esta é uma página secundária: só carrega o chunk do
// gráfico quando há dados suficientes para renderizá-lo (ver renderChart).
const RelatoriosChart = lazy(() => import("./RelatoriosChart"));

// DataTable exige rowKey estável; ReportRow não tem id próprio (é linha
// derivada de agregação), então carimba o índice original em cada linha.
type IndexedReportRow = ReportRow & { __idx: number };

const TITULO: Record<TipoFinanceiro, string> = {
  financeiro: "Relatório de Receitas e Despesas",
  receitas: "Relatório de Receitas",
  despesas: "Relatório de Despesas",
};

/** Receitas e despesas do período: resumo, gráfico, filtros por coluna e exportação (SPEC 215). */
export default function RelatorioFinanceiro({ tipo, de, ate }: { tipo: TipoFinanceiro; de?: Date; ate?: Date }) {
  const consulta = useRelatorioData(tipo, de, ate);
  const reportData = useMemo(() => consulta.data ?? [], [consulta.data]);
  const [exportando, setExportando] = useState(false);

  const ALL_COLUMNS: (keyof ReportRow)[] = [
    "Tipo",
    "Descrição",
    "Valor",
    "Dt. Vencimento",
    "Dt. Efetiva",
    "Status",
    "Projeto",
    "Cliente / Fornecedor",
    "Categoria",
    "Conta",
    "Forma Pgto",
    "Nota Fiscal",
    "Parcela",
  ];
  const DEFAULT_VISIBLE = new Set<keyof ReportRow>([
    "Tipo",
    "Descrição",
    "Valor",
    "Dt. Vencimento",
    "Status",
    "Cliente / Fornecedor",
    "Categoria",
  ]);

  const [visibleColumns, setVisibleColumns] = useState<Set<keyof ReportRow>>(() => {
    try {
      const saved = localStorage.getItem("relatorios.columns");
      if (saved) return new Set(JSON.parse(saved) as (keyof ReportRow)[]);
    } catch {
      /* ignore */
    }
    return DEFAULT_VISIBLE;
  });

  const toggleColumn = (col: keyof ReportRow) => {
    setVisibleColumns((prev) => {
      const next = new Set(prev);
      if (next.has(col)) {
        if (next.size > 1) next.delete(col);
      } else next.add(col);
      localStorage.setItem("relatorios.columns", JSON.stringify([...next]));
      return next;
    });
  };

  // --- Filtros de coluna ---
  const [filterCategoria, setFilterCategoria] = useState<string>("");
  const [filterCliente, setFilterCliente] = useState<string>("");
  const [filterStatus, setFilterStatus] = useState<string>("");
  const [filterProjeto, setFilterProjeto] = useState<string>("");
  const [filterConta, setFilterConta] = useState<string>("");

  const filters: ColumnFilters = {
    categoria: filterCategoria,
    cliente: filterCliente,
    status: filterStatus,
    projeto: filterProjeto,
    conta: filterConta,
  };

  const hasActiveFilters = !!(filterCategoria || filterCliente || filterStatus || filterProjeto || filterConta);

  const clearAllFilters = () => {
    setFilterCategoria("");
    setFilterCliente("");
    setFilterStatus("");
    setFilterProjeto("");
    setFilterConta("");
  };

  // Dados filtrados (todos os filtros aplicados)
  const filteredData = useMemo(
    () => applyFilters(reportData, filters),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reportData, filterCategoria, filterCliente, filterStatus, filterProjeto, filterConta]
  );

  // Opções inteligentes: cada select mostra apenas valores compatíveis com os demais filtros
  const filterOptions = useMemo(
    () => computeFilterOptions(reportData, filters),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reportData, filterCategoria, filterCliente, filterStatus, filterProjeto, filterConta]
  );

  // Limpa filtros órfãos (valor selecionado não existe mais nas opções disponíveis)
  useEffect(() => {
    if (filterCategoria && !filterOptions.categorias.includes(filterCategoria)) setFilterCategoria("");
    if (filterCliente && !filterOptions.clientes.includes(filterCliente)) setFilterCliente("");
    if (filterStatus && !filterOptions.status.includes(filterStatus)) setFilterStatus("");
    if (filterProjeto && !filterOptions.projetos.includes(filterProjeto)) setFilterProjeto("");
    if (filterConta && !filterOptions.contas.includes(filterConta)) setFilterConta("");
  }, [filterOptions, filterCategoria, filterCliente, filterStatus, filterProjeto, filterConta]);

  // --- Dados derivados ---

  const summary = useMemo(() => {
    const totalReceitas = filteredData.filter((r) => r.Tipo === "Receita").reduce((acc, r) => acc + (r.Valor ?? 0), 0);
    const totalDespesas = filteredData.filter((r) => r.Tipo === "Despesa").reduce((acc, r) => acc + (r.Valor ?? 0), 0);
    const saldo = totalReceitas - totalDespesas;
    const total = filteredData.reduce((acc, r) => acc + (r.Valor ?? 0), 0);
    return { totalReceitas, totalDespesas, saldo, total };
  }, [filteredData]);

  const chartData = useMemo(() => {
    const monthMap = new Map<string, { receitas: number; despesas: number }>();

    for (const row of filteredData) {
      const date = parseDDMMYYYY(row["Dt. Efetiva"]);
      if (!date) continue;
      const key = format(date, "MMM/yy", { locale: ptBR });
      const sortKey = format(date, "yyyy-MM");
      const existing = monthMap.get(sortKey) ?? { receitas: 0, despesas: 0 };

      if (row.Tipo === "Receita") {
        existing.receitas += row.Valor ?? 0;
      } else {
        existing.despesas += row.Valor ?? 0;
      }
      monthMap.set(sortKey, existing);
      // store display label
      (existing as Record<string, unknown>)._label = key;
    }

    return Array.from(monthMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => ({
        mes: (v as Record<string, unknown>)._label as string,
        Receitas: v.receitas,
        Despesas: v.despesas,
      }));
  }, [filteredData]);

  const handleExport = async (formatType: "csv" | "xlsx" | "pdf") => {
    try {
      setExportando(true);
      const filename = `relatorio-${tipo}-${format(new Date(), "yyyy-MM-dd")}`;
      const dia = (d: Date | undefined, sem: string) => (d ? format(d, "dd/MM/yyyy") : sem);
      const title = `${TITULO[tipo]} • ${dia(de, "Início")} a ${dia(ate, "Fim")}`;
      // Exporta só as colunas visíveis, na ordem canônica: o que se vê é o que se exporta.
      const columns = ALL_COLUMNS.filter((c) => visibleColumns.has(c));

      if (formatType === "csv") {
        generateCSV(filteredData, columns, filename);
      } else if (formatType === "xlsx") {
        await generateXLSX(filteredData, columns, filename);
      } else {
        await generatePDF(filteredData, columns, { title, filename, dateFrom: de, dateTo: ate });
      }

      analytics.track("relatorio_exportado", { formato: formatType, tipo });
      toast.success("Exportação iniciada", { description: "O download deve iniciar automaticamente." });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      console.error("Erro ao exportar relatório:", e);
      toast.error("Erro ao exportar", { description: message });
    } finally {
      setExportando(false);
    }
  };

  // --- Render helpers ---

  const renderChart = () => {
    if (chartData.length < 2) return null;

    return (
      <Suspense fallback={<Skeleton className="h-[220px] rounded-xl" />}>
        <RelatoriosChart chartData={chartData} tipoRelatorio={tipo} />
      </Suspense>
    );
  };

  const renderCellValue = (key: string, value: unknown) => {
    if (key === "Valor") return toCurrency(value as number);
    if (key === "Status") return <StatusBadge domain="financeiro" status={value as string} />;
    if (key === "Tipo") return <StatusBadge domain="tipo" status={value as string} />;
    if (value === null || value === undefined) return "-";
    return String(value);
  };

  const rowsWithIndex: IndexedReportRow[] = filteredData.map((row, idx) => ({ ...row, __idx: idx }));

  const reportColumns: ColumnDef<IndexedReportRow>[] = ALL_COLUMNS.map((key) => ({
    key,
    header: key,
    className: "whitespace-nowrap text-xs align-top",
    cell: (row) => renderCellValue(key, row[key]),
  }));

  const reportColumnVisibility: Record<string, boolean> = Object.fromEntries(
    ALL_COLUMNS.map((c) => [c, visibleColumns.has(c)])
  );

  const renderFilterSelect = (value: string, onChange: (v: string) => void, options: string[], placeholder: string) => (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={filterTriggerClass(!!value, "w-auto min-w-[120px]")} aria-label={placeholder}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((v) => (
          <SelectItem key={v} value={v}>
            {v}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  if (consulta.isPending) return <Esqueleto forma="painel" label="Somando os lançamentos" />;

  if (consulta.isError) {
    return (
      <Card>
        <EmptyState
          icon={FileBarChart}
          title="Não foi possível montar o relatório"
          description={getSafeErrorMessage(consulta.error, "Confira a internet e tente de novo.")}
          action={{ label: "Tentar de novo", onClick: () => void consulta.refetch() }}
        />
      </Card>
    );
  }

  if (reportData.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={FileBarChart}
          title="Nenhum lançamento neste período"
          description="Escolha um período maior para ver receitas e despesas."
        />
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none">
        {renderFilterSelect(filterCategoria, setFilterCategoria, filterOptions.categorias, "Categoria")}
        {renderFilterSelect(filterCliente, setFilterCliente, filterOptions.clientes, "Cliente / Fornecedor")}
        {renderFilterSelect(filterStatus, setFilterStatus, filterOptions.status, "Status")}
        {renderFilterSelect(filterProjeto, setFilterProjeto, filterOptions.projetos, "Projeto")}
        {renderFilterSelect(filterConta, setFilterConta, filterOptions.contas, "Conta")}
        <FilterClear count={hasActiveFilters ? 1 : 0} onClick={clearAllFilters} />
      </div>

      {/* Resumo + Gráfico lado a lado */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 shrink-0">
        <div className="lg:col-span-1 flex flex-col gap-3">
          <RelatoriosSummary summary={summary} tipoRelatorio={tipo} showBoth={tipo === "financeiro"} />
        </div>
        <div className="lg:col-span-2">
          {renderChart() ?? (
            <div className="flex items-center justify-center h-full rounded-xl border border-black/5 bg-white text-sm text-black/30">
              Dados insuficientes para gráfico
            </div>
          )}
        </div>
      </div>

      {/* Header da tabela com badge + export */}
      <div className="flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-medium text-muted-foreground">Registros</h3>
          <Badge variant="secondary" className="text-xs">
            {filteredData.length} {hasActiveFilters ? `de ${reportData.length}` : ""}
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="xs" className="gap-1.5">
                <Columns3 size={13} />
                Colunas
                {visibleColumns.size < ALL_COLUMNS.length && (
                  <span className="text-xs bg-brand text-ink rounded-tag px-1.5 py-0.5 min-w-[18px] tabular-nums">
                    {visibleColumns.size}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-52 p-2" align="end">
              <div className="space-y-1">
                <div className="flex items-center justify-between px-1 pb-1 border-b mb-1">
                  <span className="text-xs font-medium text-muted-foreground">Colunas visíveis</span>
                  <button
                    onClick={() => {
                      setVisibleColumns(new Set(ALL_COLUMNS));
                      localStorage.setItem("relatorios.columns", JSON.stringify(ALL_COLUMNS));
                    }}
                    className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-1"
                  >
                    Todas
                  </button>
                </div>
                {ALL_COLUMNS.map((col) => (
                  <label
                    key={col}
                    className="flex items-center gap-2 px-1 py-0.5 rounded hover:bg-brand/10 cursor-pointer"
                  >
                    <Checkbox
                      checked={visibleColumns.has(col)}
                      onCheckedChange={() => toggleColumn(col)}
                      className="h-3.5 w-3.5 data-[state=checked]:bg-brand data-[state=checked]:text-ink data-[state=checked]:border-brand"
                    />
                    <span className="text-xs">{col}</span>
                  </label>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="xs" variant="brand" className="gap-1.5" disabled={exportando || !filteredData.length}>
                <Download size={13} />
                Exportar
                <ChevronDown size={13} className="opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[176px]">
              <DropdownMenuLabel className="text-xs text-muted-foreground">Baixar como</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => handleExport("xlsx")} className="text-sm">
                <FileSpreadsheet size={14} className="mr-2" />
                Excel (.xlsx)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExport("csv")} className="text-sm">
                <FileText size={14} className="mr-2" />
                CSV
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExport("pdf")} className="text-sm">
                <FileDown size={14} className="mr-2" />
                PDF
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Tabela */}
      <div className="w-full border rounded-xl bg-white" style={{ minHeight: "320px" }}>
        <DataTable
          columns={reportColumns}
          columnVisibility={reportColumnVisibility}
          data={{ rows: rowsWithIndex }}
          rowKey={(row) => String(row.__idx)}
          maxHeight="60dvh"
          emptyMessage="Nenhum registro encontrado com os filtros aplicados."
          footer={
            visibleColumns.has("Valor")
              ? (cols) => {
                  const footerTotal = computeReportTotal(filteredData);
                  const valorIdx = cols.findIndex((c) => c.key === "Valor");
                  return cols.map((c, i) => (
                    <TableCell key={c.key} className="text-xs">
                      {i === 0 ? footerTotal.label : i === valorIdx ? toCurrency(footerTotal.value) : ""}
                    </TableCell>
                  ));
                }
              : undefined
          }
        />
      </div>
    </div>
  );
}
