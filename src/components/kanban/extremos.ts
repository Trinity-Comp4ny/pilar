import { createContext } from "react";

/** Manda o card para o topo ou o fim da própria coluna. O invólucro do card fornece; o menu do card mostra. */
export type IrPara = (onde: "topo" | "fim") => void;
export const ExtremosDoCard = createContext<IrPara | null>(null);
