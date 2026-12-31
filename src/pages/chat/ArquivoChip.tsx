import { lazy, Suspense, useState } from "react";
import { X } from "lucide-react";
import { arquivoDo, VISUAL_DO_ARQUIVO } from "./arquivos";
import type { ArquivoDaMensagem } from "./useChat";

const PreviaDoArquivo = lazy(() => import("./PreviaDoArquivo").then((m) => ({ default: m.PreviaDoArquivo })));

type Props = {
  arquivo: ArquivoDaMensagem;
  /** Ainda na caixa, antes de enviar. Na conversa ele vem da memória da aba, pela chave. */
  conteudo?: File;
  onTirar?: () => void;
};

/** Arquivo na caixa (com remover) ou no balão de quem mandou. Tocar abre a prévia. */
export function ArquivoChip({ arquivo, conteudo, onTirar }: Props) {
  const [aberto, setAberto] = useState(false);
  const Icone = VISUAL_DO_ARQUIVO[arquivo.tipo].icone;
  return (
    <span className="flex min-w-0 max-w-full items-center rounded-lg border border-border bg-card transition-colors hover:border-ink/30">
      <button
        type="button"
        onClick={() => setAberto(true)}
        aria-label={`Ver ${arquivo.nome}`}
        className="toque flex min-w-0 items-center gap-2.5 rounded-lg p-1.5 pr-3"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-muted text-ink">
          <Icone className="h-[18px] w-[18px]" aria-hidden />
        </span>
        <span className="flex min-w-0 flex-col text-left">
          <span className="truncate text-[13px] font-medium text-ink">{arquivo.nome}</span>
          <span className="truncate text-xs text-muted-foreground">{arquivo.detalhe}</span>
        </span>
      </button>
      {onTirar && (
        <button
          type="button"
          onClick={onTirar}
          aria-label="Tirar arquivo"
          className="toque relative mr-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors after:absolute after:-inset-1.5 hover:bg-muted hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      )}
      {aberto && (
        <Suspense fallback={null}>
          <PreviaDoArquivo
            dados={arquivo}
            arquivo={conteudo ?? (arquivo.chave ? arquivoDo(arquivo.chave) : undefined)}
            onFechar={() => setAberto(false)}
          />
        </Suspense>
      )}
    </span>
  );
}
