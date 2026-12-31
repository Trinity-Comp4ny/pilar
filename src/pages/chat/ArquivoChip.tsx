import { X } from "lucide-react";
import { VISUAL_DO_ARQUIVO } from "./arquivos";
import type { ArquivoDaMensagem } from "./useChat";

/** Arquivo na caixa (com remover) ou no balão de quem mandou. */
export function ArquivoChip({ arquivo, onTirar }: { arquivo: ArquivoDaMensagem; onTirar?: () => void }) {
  const Icone = VISUAL_DO_ARQUIVO[arquivo.tipo].icone;
  return (
    <span className="flex min-w-0 max-w-full items-center gap-2.5 rounded-lg border border-border bg-card p-1.5 pr-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-muted text-ink">
        <Icone className="h-[18px] w-[18px]" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-col text-left">
        <span className="truncate text-[13px] font-medium text-ink">{arquivo.nome}</span>
        <span className="truncate text-xs text-muted-foreground">{arquivo.detalhe}</span>
      </span>
      {onTirar && (
        <button
          type="button"
          onClick={onTirar}
          aria-label="Tirar arquivo"
          className="toque relative -mr-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors after:absolute after:-inset-1.5 hover:bg-muted hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </span>
  );
}
