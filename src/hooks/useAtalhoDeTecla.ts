import { useEffect, useRef } from "react";
import { atalhosDeLetraLigados, isSingleKeyShortcutBlocked } from "@/lib/teclado";

const JANELA_ABERTA = 'body.driver-active, [role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]';

/**
 * Atalho de uma letra (N cria, F filtra, E edita). Não dispara digitando, com janela ou menu
 * aberto, nem quando a pessoa desligou os atalhos de letra no painel "?". Sem `acao`, fica inerte.
 */
export function useAtalhoDeTecla(tecla: string, acao: (() => void) | undefined) {
  const atual = useRef(acao);
  useEffect(() => {
    atual.current = acao;
  });
  const ligado = !!acao;

  useEffect(() => {
    if (!ligado) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== tecla || e.shiftKey || isSingleKeyShortcutBlocked(e)) return;
      if (!atalhosDeLetraLigados() || document.querySelector(JANELA_ABERTA)) return;
      e.preventDefault();
      atual.current?.();
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [tecla, ligado]);
}
