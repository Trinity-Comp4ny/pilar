import { useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useSidebar } from "@/components/ui/sidebar";
import { PainelDaPaginaContext } from "./painelDaPaginaContext";

export function PainelDaPaginaProvider({ children }: { children: ReactNode }) {
  const { state, isMobile } = useSidebar();
  const [el, setEl] = useState<HTMLElement | null>(null);
  // Contador, não booleano: ao trocar de página, a nova pode montar antes de a antiga sair.
  const [ocupantes, setOcupantes] = useState(0);
  const ocupar = useCallback(() => {
    setOcupantes((n) => n + 1);
    return () => setOcupantes((n) => n - 1);
  }, []);
  const fixo = state === "expanded" && !isMobile;
  const slot = useMemo(() => ({ el, setEl, ocupado: ocupantes > 0, ocupar, fixo }), [el, ocupantes, ocupar, fixo]);
  return <PainelDaPaginaContext.Provider value={slot}>{children}</PainelDaPaginaContext.Provider>;
}

/**
 * Põe o conteúdo da página no painel do menu lateral, no lugar dos itens do módulo. Com o
 * painel recolhido nada aparece: a página mantém a própria navegação (`SectionTabs`) e só a
 * esconde quando `fixo` (de `PainelDaPaginaContext`) é verdadeiro.
 */
export function PainelDaPagina({ children }: { children: ReactNode }) {
  const { el, ocupar } = useContext(PainelDaPaginaContext);
  useLayoutEffect(() => ocupar(), [ocupar]);
  return el ? createPortal(children, el) : null;
}
