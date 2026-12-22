import { useLayoutEffect, useRef, type RefObject } from "react";
import { useLocation } from "react-router-dom";

const FADE: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }];

/** "/financeiro/fluxo" e "/financeiro/mensal" são o mesmo módulo. */
export const routeSection = (pathname: string): string => pathname.split("/")[1] ?? "";

const MOBILE = "(max-width: 767px)";

export const reduzMovimento = (): boolean =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

let fadeDispensadoEm = -Infinity;
/** O card que voa até o cabeçalho já liga as duas telas; o fade por cima apagaria o voo. */
export const dispensarFade = () => {
  fadeDispensadoEm = performance.now();
};

/**
 * Navegação comum (T05, ADR 0049 e 0069): ao trocar de módulo, a tela entra com fade.
 * Trocar de aba dentro do mesmo módulo não anima; no celular (SPEC 134) toda troca de
 * rota anima, porque lá a troca de aba é uma troca de tela inteira.
 *
 * Só opacidade, de propósito: `transform` num ancestral vira a referência de quem é
 * `position: fixed`, e a página (PageLayout) é fixa. A versão com subida de 8 px jogava a
 * tela para o lado e a encolhia para 56 px durante a animação. A subida fica no conteúdo
 * de dentro do PageLayout.
 */
export function useRouteEnter(ref: RefObject<HTMLElement>) {
  const { pathname } = useLocation();
  const section = routeSection(pathname);
  const previous = useRef({ section, pathname });

  useLayoutEffect(() => {
    const anterior = previous.current;
    previous.current = { section, pathname };
    const mobile = window.matchMedia?.(MOBILE).matches === true;
    const mudou = mobile ? anterior.pathname !== pathname : anterior.section !== section;
    if (!mudou || reduzMovimento() || performance.now() - fadeDispensadoEm < 100) return;
    ref.current?.animate?.(FADE, { duration: mobile ? 220 : 160, easing: "ease-out" });
  }, [section, pathname, ref]);
}
