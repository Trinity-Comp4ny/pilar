import type { ComponentType } from "react";

/**
 * Ícone de navegação. A navegação usa Tabler (tem grua, pilha de pranchas e demais desenhos do
 * nosso ramo); o resto do app usa Lucide. Este tipo aceita os dois, e a espessura do traço
 * vem de um lugar só: `--tema-icone-traco` em src/styles/tema.css.
 */
export type NavIcon = ComponentType<{
  size?: string | number;
  strokeWidth?: string | number;
  className?: string;
  "aria-hidden"?: boolean | "true" | "false";
}>;
