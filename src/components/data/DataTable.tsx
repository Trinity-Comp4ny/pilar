import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent, ReactNode } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  type ColumnDef as TanstackColumnDef,
  type RowSelectionState,
  type SortingFn,
  type SortingState,
} from "@tanstack/react-table";
import { AlertCircle, ChevronDown, ChevronUp, ChevronsUpDown } from "lucide-react";
import { useReordenar } from "@/components/motion/useReordenar";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { useIsMobile } from "@/hooks/use-mobile";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DataSourceResult } from "@/types/dataSource";

export interface ColumnDef<T> {
  /** Chave única da coluna (usada para ordenação e React key). */
  key: string;
  /** Cabeçalho da coluna. */
  header: ReactNode;
  /** Alinhamento do conteúdo. */
  align?: "start" | "end" | "center";
  /** Fixa a coluna à esquerda ao rolar horizontalmente. */
  stickyLeft?: boolean;
  /** Classe extra aplicada à célula (th e td). */
  className?: string;
  /**
   * Valor usado para ordenar. A presença desta função habilita o clique
   * de ordenação no cabeçalho.
   */
  getSortValue?: (row: T) => number | string;
  /** Renderiza a célula da linha. */
  cell: (row: T) => ReactNode;
  /**
   * Papel da coluna no card do celular (SPEC 134): `title` é o título, `subtitle` a linha de
   * apoio, `badge` o status e `trailing` o valor à direita. Coluna sem papel não aparece no
   * card. Se nenhuma coluna declara papel, a tabela segue como está em qualquer largura.
   */
  mobile?: "title" | "subtitle" | "badge" | "trailing";
}

interface DataTableProps<T> {
  columns: ColumnDef<T>[];
  /**
   * Fonte de dados com os três estados obrigatórios (rows, isPending, error).
   * O erro é RENDERIZADO, nunca engolido: se a query falhar, a tabela mostra
   * o estado de erro em vez de uma lista vazia enganosa.
   */
  data: DataSourceResult<T>;
  /** Extrai a chave estável de cada linha. */
  rowKey: (row: T) => string;
  /** Clique na linha (torna a linha interativa: focável, abre com Enter ou Espaço). */
  onRowClick?: (row: T) => void;
  ignoreInteractiveRowClicks?: boolean;
  /** Rótulo acessível da linha (leitor de tela), ex.: "Ver detalhes da proposta X". */
  rowLabel?: (row: T) => string;
  /** Classe extra da linha por estado (ex.: convite pendente esmaecido). */
  rowClassName?: (row: T) => string | undefined;
  /**
   * Conteúdo da linha expandida (SPEC 127). Aparece numa linha extra, com `colSpan`
   * total, para as linhas cujo id está em `expandedIds`. Devolver `null` não expande.
   */
  renderExpanded?: (row: T) => ReactNode;
  /** `compact`: cabeçalho de 36px e células com menos respiro (tabela densa de edição). */
  density?: "default" | "compact";
  /**
   * Linhas extras depois do corpo (SPEC 127), ex.: linha de "adicionar" inline. O chamador devolve
   * `<TableRow>`s completos. Com `extraRows`, a lista vazia não mostra a mensagem de vazio.
   */
  extraRows?: ReactNode;
  /** Ids (de `rowKey`) das linhas expandidas. Quem controla é o pai, em geral pelo `onRowClick`. */
  expandedIds?: ReadonlySet<string>;
  /** Coluna de ordenação inicial. */
  defaultSortKey?: string;
  defaultSortDir?: "asc" | "desc";
  /**
   * Ordenação controlada pelo pai (opt-in, junto com `onSortingChange`). Uso
   * típico: dado paginado no servidor, onde ordenar só a página em memória
   * daria resultado errado — o clique no cabeçalho deve disparar uma nova
   * busca em vez de reordenar localmente.
   */
  sortingState?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  /** Mensagem quando não há dados. */
  emptyMessage?: string;
  /**
   * Estado de vazio customizado (opt-in). Quando fornecido, substitui a
   * `emptyMessage` padrão — permite `EmptyState` com ícone e ação.
   */
  emptyState?: ReactNode;
  /** Título do estado de erro. */
  errorTitle?: string;
  /**
   * Estado de erro customizado (opt-in). Quando fornecido, substitui o estado
   * de erro padrão (ícone + mensagem) — permite botão "Tentar de novo".
   */
  errorState?: ReactNode;
  /** Nº de linhas do skeleton de carregamento. */
  loadingRows?: number;
  /** Texto do carregamento para leitor de tela (ex.: "Buscando lançamentos de outubro"). */
  loadingLabel?: string;
  /** Largura mínima da tabela (rolagem horizontal abaixo disso). */
  minWidth?: string;
  /** Larguras vêm só dos cabeçalhos: tabelas empilhadas com as mesmas colunas ficam alinhadas. */
  larguraFixa?: boolean;
  /** Altura máxima com rolagem vertical. */
  maxHeight?: string;
  /**
   * Habilita a coluna de seleção por checkbox (opt-in). O checkbox mestre no
   * cabeçalho seleciona/limpa todas as linhas visíveis.
   */
  enableRowSelection?: boolean;
  /** Notificado com as linhas selecionadas sempre que a seleção muda. */
  onSelectionChange?: (rows: T[]) => void;
  /**
   * Visibilidade de coluna controlada pelo pai (opt-in), por `key`. `false`
   * esconde a coluna. Sem esta prop, todas as colunas ficam visíveis.
   */
  columnVisibility?: Record<string, boolean>;
  /**
   * Linha de rodapé opcional (ex.: totais). Recebe as colunas efetivamente
   * visíveis, na mesma ordem das células do corpo — o chamador retorna uma
   * `<TableCell>` por coluna. Só renderiza quando há linhas (sem loading/erro/vazio).
   */
  footer?: (visibleColumns: ColumnDef<T>[]) => ReactNode;
}

const alignClass: Record<NonNullable<ColumnDef<unknown>["align"]>, string> = {
  start: "text-left",
  end: "text-right",
  center: "text-center",
};

/**
 * Comparador que preserva o comportamento anterior: strings por `localeCompare`
 * (respeita acentos pt-BR), números por subtração. Valores ausentes/não-finitos
 * são mapeados para `undefined` no accessor e posicionados pelo `sortUndefined`
 * da coluna, independentemente da direção.
 */
const mixedSortingFn: SortingFn<unknown> = (rowA, rowB, columnId) => {
  const a = rowA.getValue(columnId);
  const b = rowB.getValue(columnId);
  if (typeof a === "string" && typeof b === "string") return a.localeCompare(b);
  return (a as number) - (b as number);
};

function clickEmControle(event: MouseEvent<HTMLElement>) {
  const { target, currentTarget } = event;
  if (!(target instanceof Element) || !currentTarget.contains(target)) return true;
  const controle = target.closest('button, a, input, select, textarea, label, [contenteditable], [role="combobox"]');
  return !!controle && controle !== currentTarget && currentTarget.contains(controle);
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  onRowClick,
  ignoreInteractiveRowClicks,
  rowLabel,
  rowClassName,
  renderExpanded,
  expandedIds,
  density = "default",
  extraRows,
  defaultSortKey,
  defaultSortDir = "asc",
  sortingState,
  onSortingChange,
  emptyMessage = "Nenhum registro encontrado.",
  emptyState,
  errorTitle = "Não foi possível carregar os dados",
  errorState,
  loadingRows = 6,
  loadingLabel,
  minWidth,
  larguraFixa,
  maxHeight,
  enableRowSelection = false,
  onSelectionChange,
  columnVisibility,
  footer,
}: DataTableProps<T>) {
  const { rows, isPending = false, error = null } = data;
  const isMobile = useIsMobile();

  const isManualSorting = sortingState !== undefined && !!onSortingChange;
  const [internalSorting, setInternalSorting] = useState<SortingState>(
    defaultSortKey ? [{ id: defaultSortKey, desc: defaultSortDir === "desc" }] : []
  );
  const sorting = isManualSorting ? sortingState : internalSorting;
  const handleSortingChange = (updater: SortingState | ((old: SortingState) => SortingState)) => {
    const next = typeof updater === "function" ? updater(sorting) : updater;
    if (isManualSorting) onSortingChange!(next);
    else setInternalSorting(next);
  };
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  const tableColumns = useMemo<TanstackColumnDef<T>[]>(
    () =>
      columns.map((col) => ({
        id: col.key,
        enableSorting: !!col.getSortValue,
        sortingFn: mixedSortingFn as SortingFn<T>,
        // Primeiro clique sempre ascendente (paridade com a versão anterior);
        // o TanStack usaria "descending first" em colunas numéricas.
        sortDescFirst: false,
        sortUndefined: "last",
        accessorFn: col.getSortValue
          ? (row: T) => {
              const v = col.getSortValue!(row);
              // Não-finito vira undefined para o sortUndefined empurrá-lo ao fim.
              return typeof v === "number" && !isFinite(v) ? undefined : v;
            }
          : undefined,
      })),
    [columns]
  );

  const table = useReactTable<T>({
    data: rows,
    columns: tableColumns,
    state: { sorting, rowSelection },
    onSortingChange: handleSortingChange,
    onRowSelectionChange: setRowSelection,
    getRowId: (row) => rowKey(row),
    enableRowSelection,
    enableSortingRemoval: false,
    manualSorting: isManualSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: isManualSorting ? undefined : getSortedRowModel(),
  });

  // Ordenar ou tirar uma linha desliza as outras até o lugar novo. A mesma ref serve à
  // tabela e à lista de cards do celular: só uma das duas existe por vez.
  const linhasRef = useRef<HTMLElement>(null);
  useReordenar(linhasRef, isPending ? [] : table.getRowModel().rows.map((row) => row.id));

  // Notifica o consumidor sobre a seleção corrente (linhas originais).
  useEffect(() => {
    if (!onSelectionChange) return;
    onSelectionChange(table.getSelectedRowModel().rows.map((r) => r.original));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowSelection]);

  const visibleColumns = columnVisibility ? columns.filter((c) => columnVisibility[c.key] !== false) : columns;
  const totalCols = visibleColumns.length + (enableRowSelection ? 1 : 0);
  // `maxHeight` implica scroll vertical interno (ver wrapper abaixo); o header
  // gruda no topo desse scroll, senão ele "sobe" e some ao rolar a tabela.
  const stickyHeader = !!maxHeight;
  const compact = density === "compact";

  const selectionHead = enableRowSelection ? (
    <TableHead className={cn("w-10 sticky left-0 z-20 bg-muted/50", stickyHeader && "top-0 z-30")}>
      <Checkbox
        checked={table.getIsAllRowsSelected() ? true : table.getIsSomeRowsSelected() ? "indeterminate" : false}
        onCheckedChange={(v) => table.toggleAllRowsSelected(!!v)}
        aria-label="Selecionar todas as linhas"
      />
    </TableHead>
  ) : null;

  const headerCells = visibleColumns.map((col) => {
    const sortable = !!col.getSortValue;
    const sortState = sorting.find((s) => s.id === col.key);
    const isActive = !!sortState && sortable;
    const SortIcon = !isActive ? ChevronsUpDown : sortState!.desc ? ChevronDown : ChevronUp;
    return (
      <TableHead
        key={col.key}
        aria-sort={isActive ? (sortState!.desc ? "descending" : "ascending") : undefined}
        className={cn(
          compact && "h-9",
          col.align && alignClass[col.align],
          col.stickyLeft && "sticky left-0 z-20 bg-muted/50",
          stickyHeader && "sticky top-0 z-10 bg-card",
          col.stickyLeft && stickyHeader && "z-30",
          col.className,
          // `className` da coluna vale para largura e visibilidade; o tamanho da letra é do cabeçalho.
          "text-[13px]"
        )}
      >
        {sortable ? (
          <button
            type="button"
            onClick={() => table.getColumn(col.key)?.toggleSorting()}
            className={cn(
              "inline-flex items-center gap-1 hover:text-foreground transition-colors",
              col.align === "end" && "flex-row-reverse",
              isActive && "text-foreground"
            )}
          >
            {col.header}
            <SortIcon className="h-3.5 w-3.5 opacity-60" aria-hidden />
          </button>
        ) : (
          col.header
        )}
      </TableHead>
    );
  });

  const renderBody = () => {
    if (error) {
      return (
        <TableRow className="hover:bg-transparent">
          {/* O bloco tem a largura visível do scroll (`100cqw`, o `Table` é o container) e
              `sticky left-0` o prende à borda esquerda dela: o conteúdo centraliza na área
              que o usuário vê, não na largura total da tabela (que as colunas esticam além
              de 390px mesmo sem linha, auditoria mobile). */}
          <TableCell colSpan={totalCols} className="p-0">
            <div className="sticky left-0 w-[100cqw] px-4 py-14">
              {errorState ?? (
                <div className="flex flex-col items-center justify-center text-center px-6" role="alert">
                  <AlertCircle className="h-8 w-8 text-destructive mb-3" aria-hidden />
                  <p className="text-sm font-semibold text-foreground mb-1">{errorTitle}</p>
                  <p className="text-sm text-muted-foreground max-w-md">{error.message}</p>
                </div>
              )}
            </div>
          </TableCell>
        </TableRow>
      );
    }

    if (isPending) {
      return Array.from({ length: loadingRows }).map((_, i) => (
        <TableRow key={`sk-${i}`} className="hover:bg-transparent">
          {enableRowSelection && (
            <TableCell className="sticky left-0 z-10 bg-card">
              <Skeleton className="h-4 w-4" />
            </TableCell>
          )}
          {visibleColumns.map((col) => (
            <TableCell key={col.key} className={cn(col.stickyLeft && "sticky left-0 z-10 bg-card", col.className)}>
              <Skeleton
                className={cn("h-4 w-3/4", col.align === "end" && "ml-auto", col.align === "center" && "mx-auto")}
              />
            </TableCell>
          ))}
        </TableRow>
      ));
    }

    const bodyRows = table.getRowModel().rows;
    if (bodyRows.length === 0 && extraRows) return extraRows;
    if (bodyRows.length === 0) {
      return (
        <TableRow className="hover:bg-transparent">
          {/* Mesma regra do estado de erro: largura visível do scroll + `sticky left-0`. */}
          <TableCell colSpan={totalCols} className="p-0">
            <div
              className={cn(
                "sticky left-0 w-[100cqw]",
                emptyState ? "p-4" : "px-4 py-14 text-center text-sm text-muted-foreground"
              )}
            >
              {emptyState ?? emptyMessage}
            </div>
          </TableCell>
        </TableRow>
      );
    }

    const linhas = bodyRows.map((row) => {
      const expandida = expandedIds?.has(row.id) ? (renderExpanded?.(row.original) ?? null) : null;
      return (
        <Fragment key={row.id}>
          <TableRow
            data-linha={row.id}
            data-state={row.getIsSelected() ? "selected" : undefined}
            onClick={
              onRowClick
                ? (event) => {
                    if (!ignoreInteractiveRowClicks || !clickEmControle(event)) onRowClick(row.original);
                  }
                : undefined
            }
            // Linha clicável é alcançável por teclado. Só reage quando o foco está na própria
            // linha: Enter num botão interno continua sendo do botão.
            tabIndex={onRowClick ? 0 : undefined}
            aria-label={rowLabel?.(row.original)}
            aria-expanded={renderExpanded && expandedIds ? expandedIds.has(row.id) : undefined}
            onKeyDown={
              onRowClick
                ? (e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    onRowClick(row.original);
                  }
                : undefined
            }
            className={cn(
              onRowClick &&
                "cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              rowClassName?.(row.original)
            )}
          >
            {enableRowSelection && (
              <TableCell className="sticky left-0 z-10 bg-card" onClick={(e) => e.stopPropagation()}>
                <Checkbox
                  checked={row.getIsSelected()}
                  onCheckedChange={(v) => row.toggleSelected(!!v)}
                  aria-label="Selecionar linha"
                />
              </TableCell>
            )}
            {visibleColumns.map((col) => (
              <TableCell
                key={col.key}
                className={cn(
                  compact && "py-2",
                  col.align && alignClass[col.align],
                  col.stickyLeft && "sticky left-0 z-10 bg-card",
                  col.className
                )}
              >
                {col.cell(row.original)}
              </TableCell>
            ))}
          </TableRow>
          {expandida && (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={totalCols} className="bg-muted/30">
                {expandida}
              </TableCell>
            </TableRow>
          )}
        </Fragment>
      );
    });
    return (
      <>
        {linhas}
        {extraRows}
      </>
    );
  };

  const hasRows = !isPending && !error && table.getRowModel().rows.length > 0;

  // Celular com colunas marcadas (SPEC 134): lista em cards no lugar da tabela. Seleção por
  // checkbox continua sendo coisa de tabela, então nesse caso nada muda.
  const porPapel = (papel: NonNullable<ColumnDef<T>["mobile"]>) => visibleColumns.find((c) => c.mobile === papel);
  const emCartoes = isMobile && !enableRowSelection && visibleColumns.some((c) => c.mobile);
  if (emCartoes) {
    const colTitulo = porPapel("title");
    const colApoio = porPapel("subtitle");
    const colStatus = porPapel("badge");
    const colValor = porPapel("trailing");

    if (error) {
      return (
        <div className="w-full" role="alert">
          {errorState ?? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <AlertCircle className="mb-3 h-8 w-8 text-destructive" aria-hidden />
              <p className="mb-1 text-sm font-semibold text-foreground">{errorTitle}</p>
              <p className="max-w-md text-sm text-muted-foreground">{error.message}</p>
            </div>
          )}
        </div>
      );
    }
    if (isPending) {
      return (
        <div className="w-full space-y-2">
          {Array.from({ length: Math.min(loadingRows, 3) }).map((_, i) => (
            <div key={`sk-${i}`} className="space-y-2 rounded-2xl border bg-card px-4 py-3.5">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          ))}
          {loadingLabel && (
            <span role="status" className="sr-only">
              {loadingLabel}
            </span>
          )}
        </div>
      );
    }
    const cartoes = table.getRowModel().rows;
    if (cartoes.length === 0 && !extraRows) {
      return (
        <div className={cn("w-full", !emptyState && "py-14 text-center text-sm text-muted-foreground")}>
          {emptyState ?? emptyMessage}
        </div>
      );
    }
    return (
      <div ref={linhasRef as React.RefObject<HTMLDivElement>} className="chega-cascata w-full space-y-2">
        {cartoes.map((row) => {
          const r = row.original;
          const expandida = expandedIds?.has(row.id) ? (renderExpanded?.(r) ?? null) : null;
          return (
            <div
              key={row.id}
              data-linha={row.id}
              className={cn("overflow-hidden rounded-2xl border bg-card", onRowClick && "toque")}
            >
              <div
                onClick={
                  onRowClick
                    ? (event) => {
                        if (!ignoreInteractiveRowClicks || !clickEmControle(event)) onRowClick(r);
                      }
                    : undefined
                }
                tabIndex={onRowClick ? 0 : undefined}
                role={onRowClick ? "button" : undefined}
                aria-label={rowLabel?.(r)}
                onKeyDown={
                  onRowClick
                    ? (e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key !== "Enter" && e.key !== " ") return;
                        e.preventDefault();
                        onRowClick(r);
                      }
                    : undefined
                }
                className={cn(
                  "flex items-start gap-3 px-4 py-3.5",
                  onRowClick &&
                    "cursor-pointer transition-colors active:bg-muted/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  rowClassName?.(r)
                )}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  {colTitulo && <div className="text-[15px] font-semibold leading-snug">{colTitulo.cell(r)}</div>}
                  {colApoio && <div className="text-[13px] leading-snug text-muted-foreground">{colApoio.cell(r)}</div>}
                  {colStatus && <div className="pt-0.5">{colStatus.cell(r)}</div>}
                </div>
                {colValor && (
                  <div className="shrink-0 text-right text-[13px] tabular-nums text-muted-foreground">
                    {colValor.cell(r)}
                  </div>
                )}
              </div>
              {expandida && <div className="border-t bg-muted/30 px-4 py-3">{expandida}</div>}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className={cn("w-full", maxHeight && "overflow-y-auto")} style={maxHeight ? { maxHeight } : undefined}>
      {/* max(): o minWidth inline substituía o min-w-full da tabela e ela encolhia no conteúdo. */}
      <Table
        className={larguraFixa ? "w-full table-fixed" : undefined}
        style={minWidth ? { minWidth: `max(100%, ${minWidth})` } : undefined}
      >
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {selectionHead}
            {headerCells}
          </TableRow>
        </TableHeader>
        <TableBody
          ref={linhasRef as React.RefObject<HTMLTableSectionElement>}
          className={isPending ? undefined : "chega-cascata"}
        >
          {renderBody()}
        </TableBody>
        {footer && hasRows && (
          <TableFooter>
            <TableRow className="bg-muted/40 font-semibold hover:bg-muted/40">{footer(visibleColumns)}</TableRow>
          </TableFooter>
        )}
      </Table>
    </div>
  );
}
