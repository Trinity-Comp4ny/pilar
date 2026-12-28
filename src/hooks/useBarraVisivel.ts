import { useEffect, useState } from "react";

/** Teclado aberto: a área visível encolhe para menos que isto da janela. */
const FRACAO_COM_TECLADO = 0.75;

/**
 * Visibilidade da barra de baixo no celular: fica sempre fixa, como o cabeçalho (pedido do dono,
 * 28/12), e só sai com o teclado aberto.
 */
export function useBarraVisivel(): boolean {
  const [visivel, setVisivel] = useState(true);

  useEffect(() => {
    const aoMudarTeclado = () => {
      const vv = window.visualViewport;
      if (vv) setVisivel(vv.height >= window.innerHeight * FRACAO_COM_TECLADO);
    };
    window.visualViewport?.addEventListener("resize", aoMudarTeclado);
    return () => window.visualViewport?.removeEventListener("resize", aoMudarTeclado);
  }, []);

  return visivel;
}
