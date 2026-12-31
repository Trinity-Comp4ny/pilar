import { AreaDeSoltar } from "@/components/arquivo/AreaDeSoltar";
import { useRef, useState, type ReactNode } from "react";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { TIPOS_FOTO, TIPOS_LOGO, encolherImagem, problemaDaImagem } from "@/lib/envioDeImagem";
import { getSafeErrorMessage } from "@/lib/safeError";
import { monitoring } from "@/lib/monitoring";

interface CampoImagemProps {
  alvo: "logo" | "foto";
  url: string | null;
  /** O que aparece no lugar da imagem enquanto não há uma (iniciais). */
  reserva?: ReactNode;
  rotulo: string;
  ajuda: string;
  /** Sobe e grava a imagem; devolve a URL. */
  enviar: (arquivo: File) => Promise<string>;
  onEnviada: (url: string) => void;
}

/** Logo ou foto no primeiro acesso (SPEC 198). Sobe na hora da escolha; falhar nunca impede de seguir. */
export function CampoImagem({ alvo, url, reserva, rotulo, ajuda, enviar, onEnviada }: CampoImagemProps) {
  const input = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);

  const escolher = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    setEnviando(true);
    try {
      const imagem = await encolherImagem(arquivo);
      const problema = problemaDaImagem(imagem, alvo);
      if (problema) {
        toast.error(problema.titulo, { description: problema.descricao });
        return;
      }
      onEnviada(await enviar(imagem));
    } catch (err) {
      monitoring.captureException(err, { contexto: "onboarding_imagem", alvo });
      toast.error(alvo === "logo" ? "Não foi possível enviar o logo" : "Não foi possível enviar a foto", {
        description: getSafeErrorMessage(err, "Você pode seguir e colocar depois, em Configurações."),
      });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <AreaDeSoltar
      accept={(alvo === "logo" ? TIPOS_LOGO : TIPOS_FOTO).join(",")}
      disabled={enviando}
      aviso="Solte a imagem"
      onArquivos={([a]) => void escolher(a)}
      className="flex items-center gap-4"
    >
      <span
        className={cn(
          "flex h-16 shrink-0 items-center justify-center overflow-hidden border border-paper-border bg-surface-card text-lg font-semibold text-ink-soft",
          alvo === "foto" ? "w-16 rounded-full" : "w-28 rounded-lg"
        )}
      >
        {url ? (
          <img
            src={url}
            alt={alvo === "logo" ? "Logo do escritório" : "Sua foto"}
            className={cn("h-full w-full", alvo === "foto" ? "object-cover" : "object-contain p-1.5")}
          />
        ) : (
          (reserva ?? <Camera aria-hidden="true" className="h-5 w-5" />)
        )}
      </span>
      <div className="min-w-0 space-y-1">
        <Button type="button" variant="outline" size="sm" loading={enviando} onClick={() => input.current?.click()}>
          {url ? `Trocar ${alvo === "logo" ? "logo" : "foto"}` : rotulo}
        </Button>
        <p className="text-xs text-ink-soft">{ajuda}</p>
      </div>
      <input
        ref={input}
        type="file"
        accept={(alvo === "logo" ? TIPOS_LOGO : TIPOS_FOTO).join(",")}
        aria-label={rotulo}
        className="hidden"
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          e.target.value = "";
          void escolher(arquivo);
        }}
      />
    </AreaDeSoltar>
  );
}
