import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Classes de cabeçalho e célula (SPEC 127). Fonte única do visual de tabela: o `DataTable` as usa
 * por meio de `TableHead`/`TableCell`, e as tabelas que precisam de `<table>` própria (ex.:
 * `LancamentosTable`, virtualizada) importam daqui em vez de reescrever o estilo.
 */
export const TABLE_HEAD_CLASS = "px-4 text-left align-middle text-[13px] font-normal text-muted-foreground";
const TABLE_CELL_CLASS = "px-4 py-2.5 align-middle";
/** Densidade das listas longas e virtualizadas (muitas colunas): menos altura e menos respiro lateral. */
export const TABLE_CELL_DENSE_CLASS = "px-3 py-2.5 align-middle";

/** `container-type`: `100cqw` nos filhos = largura visível do scroll (estado vazio e erro do DataTable). */
const Table = React.forwardRef<HTMLTableElement, React.HTMLAttributes<HTMLTableElement>>(
  ({ className, ...props }, ref) => (
    <div className="relative w-full overflow-auto [container-type:inline-size]">
      <table ref={ref} className={cn("min-w-full caption-bottom text-sm tabular-nums", className)} {...props} />
    </div>
  )
);
Table.displayName = "Table";

const TableHeader = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => <thead ref={ref} className={cn("[&_tr]:border-b", className)} {...props} />
);
TableHeader.displayName = "TableHeader";

const TableBody = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => (
    <tbody ref={ref} className={cn("[&_tr:last-child]:border-0", className)} {...props} />
  )
);
TableBody.displayName = "TableBody";

const TableFooter = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => (
    <tfoot ref={ref} className={cn("border-t bg-muted/50 font-medium [&>tr]:last:border-b-0", className)} {...props} />
  )
);
TableFooter.displayName = "TableFooter";

const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement>>(
  ({ className, ...props }, ref) => (
    <tr
      ref={ref}
      className={cn(
        "border-b border-black/5 transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted",
        className
      )}
      {...props}
    />
  )
);
TableRow.displayName = "TableRow";

const TableHead = React.forwardRef<HTMLTableCellElement, React.ThHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...props }, ref) => (
    <th ref={ref} className={cn(`h-10 ${TABLE_HEAD_CLASS} has-[[role=checkbox]]:pr-0`, className)} {...props} />
  )
);
TableHead.displayName = "TableHead";

const TableCell = React.forwardRef<HTMLTableCellElement, React.TdHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...props }, ref) => (
    <td ref={ref} className={cn(TABLE_CELL_CLASS, "has-[[role=checkbox]]:pr-0", className)} {...props} />
  )
);
TableCell.displayName = "TableCell";

const TableCaption = React.forwardRef<HTMLTableCaptionElement, React.HTMLAttributes<HTMLTableCaptionElement>>(
  ({ className, ...props }, ref) => (
    <caption ref={ref} className={cn("mt-4 text-sm text-muted-foreground", className)} {...props} />
  )
);
TableCaption.displayName = "TableCaption";

export { Table, TableHeader, TableBody, TableFooter, TableHead, TableRow, TableCell, TableCaption };
