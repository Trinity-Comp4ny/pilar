import { useEffect, useRef } from "react";

/** Abre, uma única vez, o arquivo que já chegou escolhido (ex.: mandado na conversa com os agentes). */
export function useArquivoInicial(arquivo: File | undefined, pronto: boolean, abrir: (arquivo: File) => unknown) {
  const aberto = useRef(false);
  useEffect(() => {
    if (!arquivo || !pronto || aberto.current) return;
    aberto.current = true;
    void abrir(arquivo);
  }, [arquivo, pronto, abrir]);
}
