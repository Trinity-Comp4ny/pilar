import { afterEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ getDocument: vi.fn(), opcoes: { workerSrc: "" } }));
vi.mock("pdfjs-dist", () => ({ GlobalWorkerOptions: h.opcoes, getDocument: h.getDocument }));
vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({ default: "/worker.mjs" }));

import { abrirPdf, desenharFolha } from "./pdfFolha";

afterEach(() => vi.restoreAllMocks());

const pdf = () => {
  const render = vi.fn(() => ({ promise: Promise.resolve() }));
  const getPage = vi.fn(async () => ({
    getViewport: ({ scale }: { scale: number }) => ({ width: 1500 * scale, height: 1000 * scale }),
    render,
  }));
  return { render, getPage, doc: { getPage } as never };
};

it("abre o PDF com o worker empacotado", async () => {
  h.getDocument.mockReturnValue({ promise: Promise.resolve("pdf") });
  const arquivo = { arrayBuffer: async () => new ArrayBuffer(3) } as Blob;
  await expect(abrirPdf(arquivo)).resolves.toBe("pdf");
  expect(h.opcoes.workerSrc).toBe("/worker.mjs");
});

it("desenha com 3000 pontos no lado maior ou na medida pedida", async () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as never);
  const p = pdf();
  const c = await desenharFolha(p.doc, 2);
  expect([c.width, c.height]).toEqual([3000, 2000]);
  expect(p.getPage).toHaveBeenCalledWith(2);
  const d = await desenharFolha(p.doc, 1, { width: 750, height: 500 });
  expect([d.width, d.height]).toEqual([750, 500]);
  expect(p.render).toHaveBeenLastCalledWith(expect.objectContaining({ viewport: { width: 750, height: 500 } }));
});

it("sem canvas, avisa em vez de falhar calado", async () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  await expect(desenharFolha(pdf().doc, 1)).rejects.toThrow("desenhar");
});
