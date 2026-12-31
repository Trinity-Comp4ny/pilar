import { useEffect, useId, useMemo, useRef, useState, type DragEvent, type ReactNode, type Ref } from "react";
import { FileText, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { BusyMark } from "@/components/motion/BusyMark";
import { Button } from "@/components/ui/button";
import { arquivoAceito } from "@/lib/arquivoAceito";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Regras {
  /** Mesmo formato do `accept` do input. */
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  onArquivos: (arquivos: File[]) => void;
}

const temArquivo = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");
// Diálogo aberto de dentro da área é portal: o evento sobe pelo React mas o alvo está fora dela.
const dentro = (e: DragEvent) => e.currentTarget.contains(e.target as Node);

function useSoltar({ accept, multiple, disabled, onArquivos }: Regras) {
  const [arrastando, setArrastando] = useState(false);
  const receber = (e: DragEvent) => {
    if (!temArquivo(e) || !dentro(e)) return false;
    // Sem o preventDefault o navegador abre o arquivo e a pessoa perde a tela.
    e.preventDefault();
    e.stopPropagation();
    return true;
  };
  const sobre = (e: DragEvent) => {
    if (!receber(e)) return;
    if (disabled && e.dataTransfer) e.dataTransfer.dropEffect = "none";
    setArrastando(!disabled);
  };
  return {
    arrastando,
    eventos: {
      onDragEnter: sobre,
      onDragOver: sobre,
      onDragLeave: (e: DragEvent) => {
        // Passar por cima de um filho também dispara: só conta quando sai da área.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setArrastando(false);
      },
      onDrop: (e: DragEvent) => {
        if (!receber(e)) return;
        setArrastando(false);
        if (disabled) return;
        const soltos = Array.from(e.dataTransfer.files);
        const aceitos = soltos.filter((a) => arquivoAceito(a, accept));
        if (aceitos.length < soltos.length) {
          const recusados = soltos.filter((a) => !aceitos.includes(a)).map((a) => a.name);
          toast.error("Tipo de arquivo não aceito", { description: recusados.join(", ") });
        }
        if (aceitos.length > 0) onArquivos(multiple ? aceitos : aceitos.slice(0, 1));
      },
    },
  };
}

/** Torna soltável um pedaço de tela que já tem o próprio botão de envio. */
export function AreaDeSoltar({
  children,
  className,
  aviso = "Solte o arquivo aqui",
  ...regras
}: Regras & { children: ReactNode; className?: string; aviso?: ReactNode }) {
  const { arrastando, eventos } = useSoltar(regras);
  return (
    <div className={cn("relative", className)} {...eventos}>
      {children}
      {arrastando && (
        <div
          role="status"
          className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-brand bg-background/90 p-2 text-center"
        >
          <Upload className="h-6 w-6 text-ink" aria-hidden="true" />
          <span className="text-sm font-medium text-ink">{aviso}</span>
        </div>
      )}
    </div>
  );
}

function Previa({ arquivo, onRemover, disabled }: { arquivo: File; onRemover?: () => void; disabled?: boolean }) {
  const url = useMemo(
    () => (arquivo.type.startsWith("image/") ? (URL.createObjectURL?.(arquivo) ?? null) : null),
    [arquivo]
  );
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url]
  );
  return (
    <li className="flex items-center gap-3 rounded-lg border bg-card p-2 pl-3 text-left text-sm">
      {url ? (
        <img src={url} alt="" className="h-10 w-10 shrink-0 rounded-control object-cover" />
      ) : (
        <FileText className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ink">{arquivo.name}</span>
        <span className="block text-xs text-muted-foreground">{formatBytes(arquivo.size)}</span>
      </span>
      {onRemover && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Remover ${arquivo.name}`}
          disabled={disabled}
          onClick={onRemover}
        >
          <X />
        </Button>
      )}
    </li>
  );
}

export interface CampoArquivoProps extends Regras {
  /** O que escolher: "Escolher planilha". Aparece na área e é o nome do botão. */
  rotulo: string;
  /** Formatos e limite: "PDF, até 15 MB". */
  ajuda?: ReactNode;
  /** Nome do input, quando o rótulo visível não diz qual arquivo é. */
  nome?: string;
  id?: string;
  inputRef?: Ref<HTMLInputElement>;
  /** Lendo ou enviando. */
  ocupado?: boolean;
  /** Escolhidos: aparecem embaixo, com miniatura quando é imagem. */
  arquivos?: File[];
  onRemover?: (indice: number) => void;
  className?: string;
}

/** Campo de arquivo: clicar ou tocar abre o seletor, arrastar e soltar faz o mesmo. */
export function CampoArquivo({
  rotulo,
  ajuda,
  nome,
  id,
  inputRef,
  ocupado,
  arquivos,
  onRemover,
  className,
  ...regras
}: CampoArquivoProps) {
  const interno = useRef<HTMLInputElement | null>(null);
  const idRotulo = useId();
  const idAjuda = useId();
  const parado = regras.disabled || ocupado;
  const escolhidos = arquivos ?? [];

  return (
    <div className={cn("space-y-2", className)}>
      <AreaDeSoltar {...regras} disabled={parado}>
        <button
          type="button"
          disabled={parado}
          // O nome é só o rótulo; o convite para arrastar e a ajuda ficam de fora.
          aria-labelledby={idRotulo}
          aria-describedby={ajuda ? idAjuda : undefined}
          onClick={() => interno.current?.click()}
          className="toque flex min-h-24 w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border bg-muted/30 px-4 py-4 text-center transition-colors hover:border-brand hover:bg-muted disabled:pointer-events-none disabled:opacity-50"
        >
          {ocupado ? <BusyMark className="h-5 w-5" /> : <Upload className="h-5 w-5 text-ink-soft" aria-hidden="true" />}
          <span className="text-sm font-medium text-ink">
            <span id={idRotulo}>{rotulo}</span>
            {/* No toque não há o que arrastar. */}
            <span className="font-normal text-muted-foreground [@media(pointer:coarse)]:hidden"> ou arraste aqui</span>
          </span>
          {ajuda && (
            <span id={idAjuda} className="text-xs text-muted-foreground">
              {ajuda}
            </span>
          )}
        </button>
      </AreaDeSoltar>
      <input
        ref={(el) => {
          interno.current = el;
          if (typeof inputRef === "function") inputRef(el);
          else if (inputRef) (inputRef as React.MutableRefObject<HTMLInputElement | null>).current = el;
        }}
        id={id}
        type="file"
        accept={regras.accept}
        multiple={regras.multiple}
        disabled={parado}
        aria-label={nome}
        // Quem usa teclado ou leitor de tela chega pelo botão acima.
        aria-hidden="true"
        tabIndex={-1}
        className="sr-only"
        onChange={(e) => {
          const novos = Array.from(e.target.files ?? []);
          e.target.value = ""; // permite escolher o mesmo arquivo de novo
          if (novos.length > 0) regras.onArquivos(novos);
        }}
      />
      {escolhidos.length > 0 && (
        <ul className="space-y-2" aria-label="Arquivos escolhidos">
          {escolhidos.map((a, i) => (
            <Previa
              key={`${a.name}-${a.size}-${i}`}
              arquivo={a}
              disabled={parado}
              onRemover={onRemover ? () => onRemover(i) : undefined}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
