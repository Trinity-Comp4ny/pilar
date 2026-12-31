import type { PDFDocumentProxy } from "pdfjs-dist";

/** Lado maior da folha desenhada: dá para ler cota com zoom e cabe na memória do celular. */
const LADO_MAIOR = 3000;

/** Abre um PDF no navegador. O arquivo não sai do aparelho. */
export async function abrirPdf(arquivo: Blob): Promise<PDFDocumentProxy> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  return pdfjs.getDocument({ data: await arquivo.arrayBuffer() }).promise;
}

/** Desenha uma folha em papel branco. `tamanho` força a medida, para duas folhas ficarem iguais. */
export async function desenharFolha(
  pdf: PDFDocumentProxy,
  numero: number,
  tamanho?: { width: number; height: number },
  ladoMaior = LADO_MAIOR
): Promise<HTMLCanvasElement> {
  const pagina = await pdf.getPage(numero);
  const base = pagina.getViewport({ scale: 1 });
  const escala = tamanho ? tamanho.width / base.width : ladoMaior / Math.max(base.width, base.height);
  const viewport = pagina.getViewport({ scale: escala });
  const canvas = document.createElement("canvas");
  canvas.width = tamanho?.width ?? Math.round(viewport.width);
  canvas.height = tamanho?.height ?? Math.round(viewport.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("O navegador não conseguiu desenhar a folha.");
  await pagina.render({ canvasContext: ctx, viewport, background: "white" }).promise;
  return canvas;
}
