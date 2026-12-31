import { useRef } from "react";
import { Camera, X } from "lucide-react";
import { AreaDeSoltar } from "@/components/arquivo/AreaDeSoltar";
import { Label } from "@/components/ui/label";

interface RdoFotosProps {
  existentes: { id: string; url: string; path: string }[];
  novas: { preview: string }[];
  onAdicionar: (arquivos: FileList | File[] | null) => void;
  onRemoverExistente: (id: string, path: string) => void;
  onRemoverNova: (indice: number) => void;
}

/** Fotos do diário: o escritório também anexa imagem, não só o campo (spec 080). */
export function RdoFotos({ existentes, novas, onAdicionar, onRemoverExistente, onRemoverNova }: RdoFotosProps) {
  const fotoInputRef = useRef<HTMLInputElement>(null);
  return (
    <AreaDeSoltar
      accept="image/jpeg,image/png,image/webp"
      multiple
      aviso="Solte as fotos"
      onArquivos={onAdicionar}
      className="space-y-1.5 rounded-xl border border-black/5 p-3"
    >
      <Label>Fotos</Label>
      <input
        ref={fotoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => {
          onAdicionar(e.target.files);
          e.target.value = "";
        }}
      />
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {existentes.map((f) => (
          <div key={f.id} className="relative aspect-square overflow-hidden rounded-lg bg-muted">
            <img src={f.url} alt="Foto da obra" className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => onRemoverExistente(f.id, f.path)}
              aria-label="Remover foto"
              className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
        {novas.map((f, i) => (
          <div key={f.preview} className="relative aspect-square overflow-hidden rounded-lg bg-muted">
            <img src={f.preview} alt="" className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => onRemoverNova(i)}
              aria-label="Remover foto"
              className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => fotoInputRef.current?.click()}
          className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-black/15 bg-muted/40 text-muted-foreground"
        >
          <Camera className="h-5 w-5" />
          <span className="text-xs">Foto</span>
        </button>
      </div>
    </AreaDeSoltar>
  );
}
