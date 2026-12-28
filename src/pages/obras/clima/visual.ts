import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  Moon,
  Sun,
  type LucideIcon,
} from "lucide-react";
import type { CategoriaClima } from "@/pages/obras/lib/clima";

export const ICONE: Record<CategoriaClima, LucideIcon> = {
  sol: Sun,
  nuvem: Cloud,
  chuva: CloudRain,
  tempestade: CloudLightning,
  neve: CloudSnow,
  nevoa: CloudFog,
};

export const COR_CLIMA: Record<CategoriaClima, string> = {
  sol: "text-warning",
  nuvem: "text-muted-foreground",
  chuva: "text-info-strong",
  tempestade: "text-highlight-strong",
  neve: "text-info-strong",
  nevoa: "text-muted-foreground",
};

/**
 * Céu limpo/nublado à noite vira lua; os demais códigos não dependem do sol.
 * Só troca por lua quando sabemos que é noite (ehDia === false); na dúvida, dia.
 */
export function iconeClima(cat: CategoriaClima, ehDia: boolean | undefined): LucideIcon {
  if (ehDia === false) {
    if (cat === "sol") return Moon;
    if (cat === "nuvem") return CloudMoon;
  }
  return ICONE[cat];
}
export function corClima(cat: CategoriaClima, ehDia: boolean | undefined): string {
  if (ehDia === false && (cat === "sol" || cat === "nuvem")) return "text-info-strong";
  return COR_CLIMA[cat];
}

export const diaSemana = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
};
export const diaMes = (iso: string) => {
  const [, m, d] = iso.split("-").map(Number);
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
};
