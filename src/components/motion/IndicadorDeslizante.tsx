import { useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * Marca do item ativo que desliza de um item para o outro (ADR 0069): abas, seletor de
 * visão, chips e sidebar. Vai como filho direto do grupo, que precisa ser `relative
 * isolate`; o item ativo leva `data-ativo="true"`.
 *
 * O item mantém o próprio fundo ativo como reserva: ele só fica transparente
 * (`data-indicador` no grupo, ver motion.css) depois que a marca foi medida. Sem medida
 * (grupo escondido, teste), a tela continua igual à de antes.
 */
export function IndicadorDeslizante({ className }: { className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const marca = ref.current;
    const grupo = marca?.parentElement;
    if (!marca || !grupo) return;
    let anterior: Element | null = null;

    const medir = () => {
      const ativo = grupo.querySelector<HTMLElement>('[data-ativo="true"]');
      const a = ativo?.getBoundingClientRect();
      if (!ativo || !a?.width) {
        delete grupo.dataset.indicador;
        anterior = null;
        return;
      }
      const g = grupo.getBoundingClientRect();
      // Só desliza de um item para outro. Primeira medida e redimensionamento vão direto.
      marca.dataset.desliza = String(anterior !== null && anterior !== ativo);
      anterior = ativo;
      const x = a.left - g.left - grupo.clientLeft + grupo.scrollLeft;
      const y = a.top - g.top - grupo.clientTop + grupo.scrollTop;
      marca.style.width = `${a.width}px`;
      marca.style.height = `${a.height}px`;
      marca.style.transform = `translate(${x}px, ${y}px)`;
      grupo.dataset.indicador = "pronto";
    };

    medir();
    const mudou = new MutationObserver(medir);
    mudou.observe(grupo, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-ativo"] });
    const tamanho = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medir);
    tamanho?.observe(grupo);
    return () => {
      mudou.disconnect();
      tamanho?.disconnect();
      delete grupo.dataset.indicador;
    };
  }, []);

  return <span ref={ref} aria-hidden="true" className={cn("indicador-deslizante", className)} />;
}
