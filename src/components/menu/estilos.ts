import { cn } from "@/lib/utils";

/** Linha do painel do menu (item de módulo, seção do portal ultra ou do projeto aberto). */
export const itemPainel = (ativo: boolean) =>
  cn(
    "group flex min-h-9 items-center gap-2.5 rounded-control px-2.5 text-sm transition-[background-color,color,scale] duration-200 active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
    ativo ? "bg-brand-soft font-medium text-ink" : "text-ink-soft hover:bg-black/5 hover:text-ink"
  );

export const iconePainel = (ativo: boolean) =>
  cn("h-[18px] w-[18px] shrink-0", ativo ? "text-ink" : "text-muted-foreground group-hover:text-ink");

export const TITULO_GRUPO = "px-2.5 pb-1 pt-2 text-[13px] text-muted-foreground";
