import "./pilar-entrada.css";
import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * O símbolo da Pilar como coluna em perspectiva, imagem das telas de entrada.
 * Projeção oblíqua: a frente é o símbolo, a profundidade recua a 45°. Monta ao abrir e
 * continua em movimento lento (keyframes em pilar-entrada.css). Cada peça tem face da frente, topo e lateral.
 */

type Peca = { frente: string; topo: string; lado: string };

function canelura(x: number): Peca {
  return {
    frente: `M${x},439.5L${x + 25.6},439.5L${x + 25.6},202.7L${x},202.7Z`,
    topo: `M${x},202.7L${x + 25.6},202.7L${x + 34.6},193.7L${x + 9},193.7Z`,
    lado: `M${x + 25.6},439.5L${x + 34.6},430.5L${x + 34.6},193.7L${x + 25.6},202.7Z`,
  };
}

const CANELURAS: Peca[] = [canelura(151.7), canelura(263.7), canelura(375.7)];

const ABACO: Peca = {
  frente: "M78,190L455.6,190L455.6,164.4L78,164.4Z",
  topo: "M78,164.4L455.6,164.4L484,136L106.4,136Z",
  lado: "M455.6,190L484,161.6L484,136L455.6,164.4Z",
};

const CAPITEL: Peca = {
  frente: "M43.2,128.8L484.8,128.8L484.8,103.2L43.2,103.2Z",
  topo: "M43.2,103.2L484.8,103.2L518.8,69.2L77.2,69.2Z",
  lado: "M484.8,128.8L518.8,94.8L518.8,69.2L484.8,103.2Z",
};

// Chão: linhas que recuam a 45° e linhas horizontais, na mesma projeção do pilar.
// As diagonais deslizam em laço (uma casa de 32u), por isso há uma a mais à esquerda.
const CHAO_DIAGONAIS = Array.from({ length: 20 }, (_, i) => `M${-67.3 + i * 32},463.3L${23.3 + i * 32},372.7`).join("");
const CHAO_HORIZONTAIS = Array.from({ length: 9 }, (_, i) => {
  const recuo = i * 11.33;
  return `M${-35.3 + recuo},${463.3 - recuo}L${540.7 + recuo},${463.3 - recuo}`;
}).join("");

function Bloco({
  peca,
  montada,
  animacao,
  atraso,
}: {
  peca: Peca;
  montada: boolean;
  animacao: "sobe" | "assenta";
  atraso: number;
}) {
  return (
    <g
      className={montada ? `pe-peca pe-${animacao}` : "pe-tracejada"}
      style={montada ? { animationDelay: `${atraso}s` } : undefined}
      data-montada={montada}
    >
      <path className="pe-lado" d={peca.lado} />
      <path className="pe-topo" d={peca.topo} />
      <path className="pe-frente" d={peca.frente} />
    </g>
  );
}

interface PilarEntradaProps {
  /** Passo do cadastro: quantas caneluras já subiram (o resto fica tracejado). Sem valor: pilar completo. */
  passo?: 1 | 2 | 3;
  className?: string;
}

export function PilarEntrada({ passo, className }: PilarEntradaProps) {
  const completo = passo === undefined;
  const recorte = useId();
  return (
    <svg className={cn("pilar-entrada", className)} viewBox="0 0 600 520" aria-hidden="true">
      <g className="pe-chao">
        <path className="pe-chao-desliza" d={CHAO_DIAGONAIS} />
        <path d={CHAO_HORIZONTAIS} />
      </g>
      {CANELURAS.map((peca, i) => (
        <Bloco key={i} peca={peca} montada={completo || i < passo} animacao="sobe" atraso={0.35 + i * 0.12} />
      ))}
      {/* Luz que sobe por dentro das caneluras já montadas. */}
      <clipPath id={recorte}>
        {CANELURAS.slice(0, passo ?? CANELURAS.length).map((peca) => (
          <path key={peca.frente} d={peca.frente} />
        ))}
      </clipPath>
      <g clipPath={`url(#${recorte})`}>
        <rect className="pe-luz" x="140" y="445" width="280" height="70" />
      </g>
      <g className={completo ? "pe-flutua" : undefined}>
        <Bloco peca={ABACO} montada={completo} animacao="assenta" atraso={0.95} />
      </g>
      <g className={completo ? "pe-flutua pe-flutua-alto" : undefined}>
        <Bloco peca={CAPITEL} montada={completo} animacao="assenta" atraso={1.15} />
      </g>
    </svg>
  );
}
