import { useLayoutEffect, useRef, useState, type HTMLAttributes } from "react";
import { reduzMovimento } from "@/components/motion/useRouteEnter";

/**
 * Troca `{aberto && <div>...</div>}` por uma seção que abre e fecha pela altura (regra 12
 * do MOVIMENTO.md). Fechada, não fica nada na página, como antes. Aberta desde o começo,
 * não anima. Com gatilho do Radix, use `Collapsible`.
 */
export function Recolhivel({ aberto, children, ...resto }: { aberto: boolean } & HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  const [montado, setMontado] = useState(aberto);
  const eraAberto = useRef(aberto);
  // Fechando, quem chama costuma já não ter o conteúdo: segue o último que foi mostrado.
  const ultimo = useRef(children);
  if (aberto) ultimo.current = children;
  if (aberto && !montado) setMontado(true);

  useLayoutEffect(() => {
    if (eraAberto.current === aberto) return;
    eraAberto.current = aberto;
    const el = ref.current;
    // Fechando, o conteúdo ainda está na tela mas já não recebe foco nem clique.
    if (el) el.inert = !aberto;
    if (!el || typeof el.animate !== "function" || reduzMovimento()) {
      setMontado(aberto);
      return;
    }
    const { paddingTop, paddingBottom, marginTop, marginBottom } = getComputedStyle(el);
    const inteiro = { height: `${el.offsetHeight}px`, opacity: 1, paddingTop, paddingBottom, marginTop, marginBottom };
    const nada = {
      height: "0px",
      opacity: 0,
      paddingTop: "0px",
      paddingBottom: "0px",
      marginTop: "0px",
      marginBottom: "0px",
    };
    el.style.overflow = "hidden";
    const animacao = el.animate(aberto ? [nada, inteiro] : [inteiro, nada], {
      duration: aberto ? 240 : 180,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      fill: aberto ? "none" : "forwards",
    });
    animacao.onfinish = () => {
      el.style.overflow = "";
      if (!aberto) setMontado(false);
    };
    return () => {
      animacao.onfinish = null;
      animacao.cancel();
      el.style.overflow = "";
    };
  }, [aberto]);

  if (!montado && !aberto) return null;
  return (
    <div ref={ref} {...resto}>
      {aberto ? children : ultimo.current}
    </div>
  );
}
