import { useRef, useState, type ReactNode } from "react";
import { Archive, Check, CheckCheck, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { decidirDeslize, ehHorizontal, limitarDeslize } from "@/lib/gestos";
import { haptico } from "@/lib/haptico";

// `rotulo` é o que a ação é; `solte` completa "Solte para ..." quando soltar já executa.
const TIPOS = {
  lida: { rotulo: "Lida", solte: "marcar", Icone: CheckCheck, className: "bg-chart-success text-white" },
  concluir: { rotulo: "Concluir", solte: "concluir", Icone: Check, className: "bg-chart-success text-white" },
  arquivar: { rotulo: "Arquivar", solte: "arquivar", Icone: Archive, className: "bg-primary text-white" },
  baixa: { rotulo: "Dar baixa", solte: "dar baixa", Icone: Check, className: "bg-brand text-ink" },
  excluir: {
    rotulo: "Excluir",
    solte: "excluir",
    Icone: Trash2,
    className: "bg-destructive text-destructive-foreground",
  },
} as const;

export interface AcaoDeslize {
  tipo: keyof typeof TIPOS;
  /** Troca o nome e o verbo do tipo (ex.: baixa vira "Receber"/"receber"). */
  rotulo?: string;
  solte?: string;
  onAcionar: () => void;
}

export interface SwipeRowProps {
  children: ReactNode;
  /** Revelada ao arrastar para a direita. */
  acaoEsquerda?: AcaoDeslize;
  /** Revelada ao arrastar para a esquerda. */
  acaoDireita?: AcaoDeslize;
  /** A linha também se arrasta com o dedo parado (dnd): gesto que começa depois disso é arraste. */
  segurarArrasta?: boolean;
  className?: string;
}

const LARGURA_ACAO = 88;
/** Tempo de toque parado em que o @hello-pangea/dnd levanta o item. */
const MS_PARA_ARRASTAR = 120;

/**
 * Linha de lista deslizável (celular): arrasta para um lado e solta para executar a ação
 * (arquivar, marcar como lida, aprovar). Só reage a toque; mouse e teclado seguem usando os
 * botões da própria linha, que continuam sendo o caminho acessível. Gesto vertical rola a página.
 */
export function SwipeRowImpl({ children, acaoEsquerda, acaoDireita, segurarArrasta, className }: SwipeRowProps) {
  const [dx, setDx] = useState(0);
  const [solto, setSolto] = useState(true);
  const inicio = useRef<{ x: number; y: number; t: number } | null>(null);
  const travado = useRef(false);
  const passouLimiar = useRef(false);
  const arrastou = useRef(false);
  const larguraEsq = acaoEsquerda ? LARGURA_ACAO : 0;
  const larguraDir = acaoDireita ? LARGURA_ACAO : 0;

  if (!acaoEsquerda && !acaoDireita) return <div className={className}>{children}</div>;

  const aoTocar = (e: React.PointerEvent) => {
    if (e.pointerType !== "touch") return;
    inicio.current = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    travado.current = false;
    passouLimiar.current = false;
    arrastou.current = false;
  };

  const aoMover = (e: React.PointerEvent) => {
    if (!inicio.current || e.pointerType !== "touch") return;
    const ddx = e.clientX - inicio.current.x;
    const ddy = e.clientY - inicio.current.y;
    if (!travado.current) {
      if (segurarArrasta && e.timeStamp - inicio.current.t >= MS_PARA_ARRASTAR) {
        inicio.current = null;
        return;
      }
      if (Math.abs(ddy) > 12 && !ehHorizontal(ddx, ddy)) {
        inicio.current = null;
        return;
      }
      if (!ehHorizontal(ddx, ddy)) return;
      travado.current = true;
      arrastou.current = true;
      setSolto(false);
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    }
    const valor = limitarDeslize(ddx, larguraEsq, larguraDir);
    setDx(valor);
    const passou = decidirDeslize(valor, larguraEsq, larguraDir) !== "volta";
    if (passou && !passouLimiar.current) haptico("leve");
    passouLimiar.current = passou;
  };

  const aoSoltar = () => {
    const decisao = travado.current ? decidirDeslize(dx, larguraEsq, larguraDir) : "volta";
    inicio.current = null;
    travado.current = false;
    setSolto(true);
    setDx(0);
    if (decisao === "esquerda") acaoEsquerda?.onAcionar();
    if (decisao === "direita") acaoDireita?.onAcionar();
  };

  // Toque que virou arrasto não deve disparar o clique da linha ao soltar.
  const aoClicarCaptura = (e: React.MouseEvent) => {
    if (arrastou.current) {
      arrastou.current = false;
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const escolhida = dx > 0 ? acaoEsquerda : dx < 0 ? acaoDireita : undefined;
  const tipo = escolhida && TIPOS[escolhida.tipo];
  // Armada: soltar agora executa. O texto muda junto com a vibração.
  const armada = decidirDeslize(dx, larguraEsq, larguraDir) !== "volta";

  return (
    <div className={cn("relative overflow-hidden", className)}>
      {escolhida && tipo && (
        <div
          aria-hidden
          className={cn(
            "absolute inset-y-0 flex overflow-hidden",
            dx > 0 ? "left-0" : "right-0 justify-end",
            tipo.className
          )}
          style={{ width: Math.abs(dx) + 1 }}
        >
          {/* Largura fixa presa à borda: o texto vai sendo descoberto, sem reflow. */}
          <div className="flex w-20 shrink-0 flex-col items-center justify-center gap-0.5 text-center text-xs font-semibold leading-tight">
            <tipo.Icone
              className={cn(
                "h-4 w-4 transition-[scale,opacity] duration-150 motion-reduce:transition-none",
                armada ? "scale-125" : "opacity-70"
              )}
            />
            {armada ? (
              <>
                <span>Solte para</span>
                <span>{escolhida.solte ?? tipo.solte}</span>
              </>
            ) : (
              <span>{escolhida.rotulo ?? tipo.rotulo}</span>
            )}
          </div>
        </div>
      )}
      <div
        className={cn(
          "relative touch-pan-y bg-background",
          solto && "transition-transform duration-200 ease-out motion-reduce:transition-none"
        )}
        style={{ transform: `translate3d(${dx}px,0,0)` }}
        onPointerDown={aoTocar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerCancel={() => {
          inicio.current = null;
          travado.current = false;
          setSolto(true);
          setDx(0);
        }}
        onClickCapture={aoClicarCaptura}
      >
        {children}
      </div>
    </div>
  );
}
