import { AreaDeSoltar } from "@/components/arquivo/AreaDeSoltar";
import { useRef, type ReactNode } from "react";
import { FileText, ImageIcon, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ANEXO_ACCEPT,
  erroDoArquivo,
  palpiteTipo,
  TIPOS_ANEXO,
  type AnexoPendente,
  type TipoAnexo,
} from "@/lib/anexosLancamento";

/** Separa o que serve do que não serve; avisa o que ficou de fora. */
function receberAnexos(arquivos: File[], pago: boolean, onEscolher: (novos: AnexoPendente[]) => void) {
  const erros = arquivos.map(erroDoArquivo).filter(Boolean);
  if (erros.length > 0) toast.error("Arquivo não aceito", { description: erros.join(" ") });
  const novos = arquivos
    .filter((a) => !erroDoArquivo(a))
    .map((arquivo) => ({ id: crypto.randomUUID(), arquivo, tipo: palpiteTipo(arquivo.name, pago) }));
  if (novos.length > 0) onEscolher(novos);
}

/** Bloco de anexos que também aceita arquivo arrastado. */
export function SoltarAnexos({
  onEscolher,
  pago,
  disabled,
  className,
  children,
}: {
  onEscolher: (novos: AnexoPendente[]) => void;
  pago: boolean;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <AreaDeSoltar
      accept={ANEXO_ACCEPT}
      multiple
      disabled={disabled}
      className={className}
      aviso="Solte para anexar"
      onArquivos={(arquivos) => receberAnexos(arquivos, pago, onEscolher)}
    >
      {children}
    </AreaDeSoltar>
  );
}

/** Botão que abre câmera, galeria ou arquivos (o aparelho decide) e devolve só o que serve. */
export function BotaoAnexar({
  onEscolher,
  pago,
  loading,
  rotulo = "Anexar",
}: {
  onEscolher: (novos: AnexoPendente[]) => void;
  pago: boolean;
  loading?: boolean;
  rotulo?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        accept={ANEXO_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-label="Escolher nota, boleto ou comprovante"
        onChange={(e) => {
          const arquivos = [...(e.target.files ?? [])];
          e.target.value = ""; // permite escolher o mesmo arquivo de novo
          receberAnexos(arquivos, pago, onEscolher);
        }}
      />
      <Button type="button" variant="outline" size="sm" loading={loading} onClick={() => input.current?.click()}>
        <Paperclip aria-hidden="true" />
        {rotulo}
      </Button>
    </>
  );
}

export function SeletorTipoAnexo({
  value,
  onChange,
  nome,
  disabled,
}: {
  value: TipoAnexo;
  onChange: (t: TipoAnexo) => void;
  nome: string;
  disabled?: boolean;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as TipoAnexo)} disabled={disabled}>
      <SelectTrigger aria-label={`Tipo de ${nome}`} className="h-8 w-[132px] shrink-0 text-xs max-sm:flex-1">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {TIPOS_ANEXO.map((t) => (
          <SelectItem key={t.value} value={t.value}>
            {t.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function IconeAnexo({ mime }: { mime: string }) {
  const Icone = mime.startsWith("image/") ? ImageIcon : FileText;
  return <Icone className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />;
}

/** Anexos escolhidos antes de salvar: sobem junto com o lançamento ou com o pagamento. */
export function AnexosCampo({
  value,
  onChange,
  pago,
  disabled,
}: {
  value: AnexoPendente[];
  onChange: (v: AnexoPendente[]) => void;
  /** Lançamento já pago: o palpite de tipo vira comprovante. */
  pago: boolean;
  disabled?: boolean;
}) {
  return (
    <SoltarAnexos
      pago={pago}
      disabled={disabled}
      className="space-y-2"
      onEscolher={(novos) => onChange([...value, ...novos])}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <Label>Anexos</Label>
          <p className="text-xs text-muted-foreground">Nota, boleto ou comprovante. Foto ou PDF, até 10 MB.</p>
        </div>
        <BotaoAnexar pago={pago} loading={disabled} onEscolher={(novos) => onChange([...value, ...novos])} />
      </div>
      {value.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {value.map((a) => (
            // Celular: o nome ocupa a linha de cima inteira; ao lado do tipo só cabiam umas 8 letras.
            <li key={a.id} className="flex items-center gap-2 px-3 py-2 max-sm:flex-wrap">
              <span className="flex min-w-0 flex-1 items-center gap-2 max-sm:basis-full" title={a.arquivo.name}>
                <IconeAnexo mime={a.arquivo.type} />
                <span className="line-clamp-2 min-w-0 text-sm [overflow-wrap:anywhere] sm:line-clamp-1">
                  {a.arquivo.name}
                </span>
              </span>
              <SeletorTipoAnexo
                value={a.tipo}
                nome={a.arquivo.name}
                disabled={disabled}
                onChange={(tipo) => onChange(value.map((x) => (x.id === a.id ? { ...x, tipo } : x)))}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                disabled={disabled}
                aria-label={`Tirar ${a.arquivo.name}`}
                onClick={() => onChange(value.filter((x) => x.id !== a.id))}
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </SoltarAnexos>
  );
}
