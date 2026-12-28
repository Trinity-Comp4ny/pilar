import { useEffect, type RefObject } from "react";
import { haptico } from "@/lib/haptico";

/** Deslocamento (px) a partir do qual o toque vira arrasto. */
const FOLGA = 8;

/**
 * Arrastar a lente verde da barra de baixo entre as abas, como nos apps nativos: a lente segue o
 * dedo e, ao soltar, abre a aba de baixo dele. O toque simples segue com o clique de sempre.
 * Componente sem marcação, carregado sob demanda: o gesto fica fora do bundle de entrada.
 */
export function ArrasteDasAbas({ barra }: { barra: RefObject<HTMLElement | null> }) {
  useEffect(() => {
    const nav = barra.current;
    if (!nav) return;
    let gesto: { x: number; arrastando: boolean; indice: number } | null = null;
    let engolirClique = false;

    const lente = () => nav.querySelector<HTMLElement>(".vidro-lente");
    const limpar = () => {
      gesto = null;
      delete nav.dataset.arrastando;
      lente()?.style.removeProperty("--lente-arrasto");
    };

    const tocar = (e: PointerEvent) => {
      engolirClique = false;
      gesto = { x: e.clientX, arrastando: false, indice: -1 };
    };
    const mover = (e: PointerEvent) => {
      if (!gesto) return;
      if (!gesto.arrastando) {
        if (Math.abs(e.clientX - gesto.x) < FOLGA) return;
        gesto.arrastando = true;
        nav.setPointerCapture?.(e.pointerId);
        nav.dataset.arrastando = "true";
      }
      const total = nav.querySelectorAll("[data-aba]").length;
      const r = nav.getBoundingClientRect();
      const posicao = Math.min(Math.max((e.clientX - r.left) / (r.width / total) - 0.5, 0), total - 1);
      const indice = Math.round(posicao);
      if (gesto.indice >= 0 && indice !== gesto.indice) haptico("leve");
      gesto.indice = indice;
      lente()?.style.setProperty("--lente-arrasto", String(posicao));
    };
    const soltar = () => {
      const g = gesto;
      limpar();
      if (!g?.arrastando) return;
      nav.querySelectorAll<HTMLElement>("[data-aba]")[g.indice]?.click();
      // O clique que o navegador ainda dispara depois do arrasto não pode contar de novo.
      engolirClique = true;
    };
    const clicar = (e: MouseEvent) => {
      if (!engolirClique || !e.isTrusted) return;
      engolirClique = false;
      e.preventDefault();
      e.stopPropagation();
    };

    const ouvintes = [
      ["pointerdown", tocar],
      ["pointermove", mover],
      ["pointerup", soltar],
      ["pointercancel", limpar],
    ] as const;
    ouvintes.forEach(([tipo, fn]) => nav.addEventListener(tipo, fn));
    nav.addEventListener("click", clicar, true);
    return () => {
      ouvintes.forEach(([tipo, fn]) => nav.removeEventListener(tipo, fn));
      nav.removeEventListener("click", clicar, true);
    };
  }, [barra]);

  return null;
}
