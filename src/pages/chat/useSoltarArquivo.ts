import { useState, type DragEvent } from "react";

const temArquivo = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");

/** Arrastar um arquivo para a conversa. */
export function useSoltarArquivo(onArquivo: (arquivo: File | undefined) => void) {
  const [arrastando, setArrastando] = useState(false);
  return {
    arrastando,
    eventos: {
      onDragOver: (e: DragEvent) => {
        if (!temArquivo(e)) return;
        e.preventDefault();
        setArrastando(true);
      },
      onDragLeave: (e: DragEvent) => {
        // Passar por cima de um filho também dispara: só conta quando sai da área.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setArrastando(false);
      },
      onDrop: (e: DragEvent) => {
        if (!temArquivo(e)) return;
        e.preventDefault();
        setArrastando(false);
        onArquivo(e.dataTransfer.files[0]);
      },
    },
  };
}
