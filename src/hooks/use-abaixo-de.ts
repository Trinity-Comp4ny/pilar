import * as React from "react";

/** `true` enquanto a janela é mais estreita que `limite` (px). */
export function useAbaixoDe(limite: number) {
  const [abaixo, setAbaixo] = React.useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth < limite;
  });

  React.useEffect(() => {
    // Sem matchMedia (jsdom, ambientes antigos) vale a largura lida na montagem.
    const mql = window.matchMedia?.(`(max-width: ${limite - 1}px)`);
    const onChange = () => {
      setAbaixo(window.innerWidth < limite);
    };
    mql?.addEventListener("change", onChange);
    setAbaixo(window.innerWidth < limite);
    return () => mql?.removeEventListener("change", onChange);
  }, [limite]);

  return abaixo;
}
