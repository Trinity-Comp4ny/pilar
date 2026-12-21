import { useLayoutEffect, useRef, type RefObject } from "react";
import { reduzMovimento } from "@/components/motion/useRouteEnter";

const LIMITE = 60;

/**
 * Linhas deslizam até a posição nova quando a ordem muda (ordenar, concluir, excluir),
 * em vez de trocar de lugar de uma vez (ADR 0069). `ordem` são as chaves na ordem atual;
 * o filho de cada uma leva `data-linha={chave}`. Lista longa (mais de 60) troca direto.
 */
export function useReordenar(ref: RefObject<HTMLElement>, ordem: string[]) {
  const jaChegou = useRef(false);
  const antes = useRef(new Map<string, number>());
  const chave = ordem.join("|");
  const longa = ordem.length > LIMITE;

  useLayoutEffect(() => {
    const anteriores = antes.current;
    const agora = new Map<string, number>();
    antes.current = agora;
    const lista = ref.current;
    if (!lista) return;
    // Mover um elemento reinicia a animação CSS dele: sem isto, a linha que muda de lugar
    // sumiria e chegaria de novo (`.chega-cascata`). A cascata vale só na primeira chegada.
    if (!chave) delete lista.dataset.assentada;
    else if (jaChegou.current) lista.dataset.assentada = "true";
    jaChegou.current = chave !== "";
    if (!chave || longa) return;
    const parado = reduzMovimento();
    lista.querySelectorAll<HTMLElement>("[data-linha]").forEach((linha) => {
      const id = linha.dataset.linha ?? "";
      const topo = linha.offsetTop;
      agora.set(id, topo);
      const delta = (anteriores.get(id) ?? topo) - topo;
      if (!delta || parado) return;
      linha.animate?.([{ transform: `translateY(${delta}px)` }, { transform: "none" }], {
        duration: 320,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      });
    });
  }, [chave, longa, ref]);
}
