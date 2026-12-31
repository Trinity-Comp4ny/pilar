import { useEffect, useRef } from "react";
import { ArrowUp, FolderKanban, Square, X } from "lucide-react";
import { ArquivoChip } from "./ArquivoChip";
import { Anexar } from "./Anexar";
import type { ArquivoDaMensagem } from "./useChat";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";

type Props = {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  onStop: () => void;
  loading: boolean;
  autoFocus?: boolean;
  projetos: { id: string; label: string }[];
  projetoAtivo: string | null;
  onProjeto: (id: string | null) => void;
  anexo: (ArquivoDaMensagem & { arquivo?: File }) | null;
  onAnexo: (arquivo: File | undefined) => void;
  onTirarAnexo: () => void;
  /** No computador dá para soltar o arquivo na conversa. */
  podeSoltar?: boolean;
};

const ALTURA_MAXIMA = 160;

/** Caixa de mensagem: uma linha que cresce com o texto, com o projeto em foco e o enviar dentro. */
export function Caixa({
  value,
  onChange,
  onSend,
  onStop,
  loading,
  autoFocus,
  projetos,
  projetoAtivo,
  onProjeto,
  anexo,
  onAnexo,
  onTirarAnexo,
  podeSoltar,
}: Props) {
  // Arquivo escolhido no computador: o foco vai ao texto, e o Enter já envia. No celular abriria o teclado.
  useEffect(() => {
    if (anexo && podeSoltar) ref.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!anexo]);
  const podeEnviar = (value.trim().length > 0 || !!anexo) && !loading;
  const projeto = projetos.find((p) => p.id === projetoAtivo)?.label;
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const ta = ref.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, ALTURA_MAXIMA)}px`;
  }, [value]);

  const redondo =
    "toque grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand text-ink transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground";

  return (
    <div className="rounded-[26px] border border-border bg-card p-1.5 shadow-elegant transition-colors focus-within:border-ink/30">
      {anexo && (
        <div className="chega flex px-1 pb-1.5 pt-0.5">
          <ArquivoChip arquivo={anexo} conteudo={anexo.arquivo} onTirar={onTirarAnexo} />
        </div>
      )}
      {projeto && (
        <div className="flex px-1.5 pb-1 pt-1">
          <span className="flex min-w-0 items-center gap-1.5 rounded-tag bg-muted py-1 pl-2.5 pr-1 text-xs text-ink">
            <FolderKanban className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{projeto}</span>
            <button
              type="button"
              onClick={() => onProjeto(null)}
              aria-label="Remover projeto em foco"
              className="relative grid h-5 w-5 shrink-0 place-items-center rounded-full after:absolute after:-inset-2.5 hover:bg-black/10"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        </div>
      )}
      <div className="flex items-end gap-0.5">
        <Anexar onArquivo={onAnexo} desabilitado={loading} />
        <Select value="" onValueChange={(v) => onProjeto(v || null)}>
          <SelectTrigger
            aria-label="Escolher projeto em foco"
            title="Focar em um projeto"
            className="h-10 w-10 shrink-0 justify-center rounded-full border-0 bg-transparent p-0 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-ink [&>svg:last-child]:hidden"
          >
            <FolderKanban className="h-5 w-5" />
          </SelectTrigger>
          <SelectContent>
            {projetos.length === 0 ? (
              <div className="px-2 py-1.5 text-xs text-ink-muted">Nenhum projeto</div>
            ) : (
              projetos.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.label}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
        <textarea
          ref={ref}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onSend();
            }
          }}
          onPaste={(e) => {
            // Print colado vira anexo; texto colado segue normal.
            const colado = e.clipboardData.files[0];
            if (!colado) return;
            e.preventDefault();
            onAnexo(colado);
          }}
          placeholder={
            anexo
              ? "Pergunte ou diga o que fazer"
              : projeto
                ? "Pergunte sobre o projeto"
                : podeSoltar
                  ? "Pergunte aos agentes ou solte um arquivo aqui"
                  : "Pergunte aos agentes"
          }
          aria-label="Mensagem para os agentes"
          rows={1}
          autoFocus={autoFocus}
          enterKeyHint="send"
          className="max-h-40 min-h-10 w-full flex-1 resize-none overflow-y-auto bg-transparent px-1 py-2 text-[15px] leading-6 text-foreground outline-hidden placeholder:text-muted-foreground max-md:text-base max-md:leading-6"
        />
        {loading ? (
          <button type="button" onClick={onStop} aria-label="Parar geração" className={redondo}>
            <Square className="h-3.5 w-3.5 fill-current" />
          </button>
        ) : (
          <button
            type="button"
            // Mantém o foco na caixa: o teclado do celular não fecha a cada envio.
            onPointerDown={(e) => e.preventDefault()}
            onClick={onSend}
            disabled={!podeEnviar}
            aria-label="Enviar"
            className={redondo}
          >
            <ArrowUp className="h-5 w-5" />
          </button>
        )}
      </div>
    </div>
  );
}
