import { useEffect, useRef, useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AmbienteNaRevisao } from "../../lib/projetoLido";

const ZOOMS = [1, 2, 4, 6];
const ZOOM_DO_AMBIENTE = 4;

export interface FolhaAberta {
  arquivo: string;
  folha: number;
}

/** A prancha com cada ambiente marcado. Escolher um na lista aproxima a folha dele. */
export function FolhaDoProjeto({
  aberta,
  ambientes,
  escolhido,
  onEscolher,
  onFechar,
  desenhar,
}: {
  aberta: FolhaAberta;
  ambientes: AmbienteNaRevisao[];
  escolhido: string | null;
  onEscolher: (id: string) => void;
  /** No celular a folha abre por cima da lista e precisa fechar. */
  onFechar: () => void;
  desenhar: (arquivo: string, folha: number) => Promise<HTMLCanvasElement | null>;
}) {
  const { arquivo, folha } = aberta;
  const [desenho, setDesenho] = useState<{ de: string; canvas: HTMLCanvasElement | null } | null>(null);
  const [zoom, setZoom] = useState(1);
  const papel = useRef<HTMLCanvasElement>(null);
  const janela = useRef<HTMLDivElement>(null);
  const chave = `${arquivo}|${folha}`;
  const canvas = desenho?.de === chave ? desenho.canvas : undefined;
  const daFolha = ambientes.filter((a) => a.arquivo === arquivo && a.folha === folha && a.lugar);
  const alvo = daFolha.find((a) => a.id === escolhido)?.lugar;

  useEffect(() => {
    let vale = true;
    desenhar(arquivo, folha)
      .catch(() => null)
      .then((c) => vale && setDesenho({ de: chave, canvas: c }));
    return () => {
      vale = false;
    };
  }, [desenhar, arquivo, folha, chave]);

  useEffect(() => {
    const c = papel.current;
    if (!c || !canvas) return;
    c.width = canvas.width;
    c.height = canvas.height;
    c.getContext("2d")?.drawImage(canvas, 0, 0);
  }, [canvas]);

  const [ultimo, setUltimo] = useState<string | null>(null);
  if (escolhido !== ultimo) {
    setUltimo(escolhido);
    if (alvo) setZoom(ZOOM_DO_AMBIENTE);
  }
  useEffect(() => {
    const j = janela.current;
    if (!j || !alvo) return;
    j.scrollIntoView?.({ block: "nearest" });
    j.scrollLeft = (alvo.x + alvo.l / 2) * j.scrollWidth - j.clientWidth / 2;
    j.scrollTop = (alvo.y + alvo.a / 2) * j.scrollHeight - j.clientHeight / 2;
  }, [alvo, zoom, canvas]);

  const passo = (d: 1 | -1) => setZoom((z) => ZOOMS[ZOOMS.indexOf(z) + d] ?? z);

  return (
    <figure className="min-w-0 space-y-2">
      <figcaption className="flex items-center justify-between gap-2 text-sm">
        <span className="min-w-0 truncate" title={arquivo}>
          Folha {folha} · {arquivo}
        </span>
        <span className="flex shrink-0 gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Afastar"
            disabled={zoom === 1}
            onClick={() => passo(-1)}
          >
            <Minus className="h-4 w-4" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Aproximar"
            disabled={zoom === ZOOMS[ZOOMS.length - 1]}
            onClick={() => passo(1)}
          >
            <Plus className="h-4 w-4" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label="Fechar a folha"
            onClick={onFechar}
          >
            <X className="h-4 w-4" aria-hidden />
          </Button>
        </span>
      </figcaption>
      <div ref={janela} className="max-h-[42dvh] overflow-auto rounded-lg border bg-muted">
        {canvas === undefined ? (
          <Esqueleto forma="painel" linhas={4} label="Desenhando a folha" className="p-4" />
        ) : canvas === null ? (
          <p className="p-4 text-sm text-muted-foreground">
            Não consegui desenhar esta folha. A lista continua valendo.
          </p>
        ) : (
          <div className="relative" style={{ width: `${zoom * 100}%` }}>
            <canvas ref={papel} role="img" aria-label={`Folha ${folha} de ${arquivo}`} className="block w-full" />
            {daFolha.map((a) => (
              <button
                key={a.id}
                type="button"
                aria-label={`Mostrar ${a.nome} na lista`}
                onClick={() => onEscolher(a.id)}
                style={{
                  left: `${a.lugar!.x * 100}%`,
                  top: `${a.lugar!.y * 100}%`,
                  width: `${a.lugar!.l * 100}%`,
                  height: `${a.lugar!.a * 100}%`,
                }}
                className={cn(
                  "absolute rounded-tag outline-2 outline-offset-2 focus-visible:outline-ring",
                  a.id === escolhido
                    ? "bg-brand/40 outline-solid outline-ink"
                    : a.entra
                      ? "bg-brand/30 outline-solid outline-brand"
                      : "bg-black/5 outline-dashed outline-black/30"
                )}
              />
            ))}
          </div>
        )}
      </div>
    </figure>
  );
}
