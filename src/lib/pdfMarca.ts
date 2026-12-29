// Marca comum dos PDFs que saem para o cliente (proposta e estimativa por escopo): cores, rodapé e logo.
import type { jsPDF as JsPDFType } from "jspdf";

export const INK: [number, number, number] = [26, 26, 26];
export const BRAND: [number, number, number] = [164, 236, 134];
export const BRAND_SOFT: [number, number, number] = [236, 249, 229];
export const PAGE_W = 210;
export const PAGE_H = 297;
export const MARGIN = 14;

// Símbolo do Pilar em vetor (viewBox 110.4 x 90.4); `w` é a largura final em mm.
function desenharMarca(doc: JsPDFType, x: number, y: number, w: number, cor: [number, number, number]) {
  const k = w / 110.4;
  doc.setDrawColor(cor[0], cor[1], cor[2]);
  doc.setLineWidth(6.4 * k);
  doc.setLineCap("round");
  const traco = (x1: number, y1: number, x2: number, y2: number) =>
    doc.line(x + x1 * k, y + y1 * k, x + x2 * k, y + y2 * k);
  traco(3.2, 3.2, 107.2, 3.2);
  traco(11.2, 19.2, 99.2, 19.2);
  traco(27.2, 31.2, 27.2, 87.2);
  traco(55.2, 31.2, 55.2, 87.2);
  traco(83.2, 31.2, 83.2, 87.2);
}

export function decorarPaginas(doc: JsPDFType) {
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    desenharMarca(doc, PAGE_W - MARGIN - 8, 10, 8, INK);
    doc.setDrawColor(BRAND[0], BRAND[1], BRAND[2]);
    doc.setLineWidth(0.5);
    doc.line(MARGIN, PAGE_H - 15, PAGE_W - MARGIN, PAGE_H - 15);
    desenharMarca(doc, MARGIN, PAGE_H - 12, 5, INK);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(120);
    doc.text("Feito com a Pilar  ·  pilarsoft.com.br", MARGIN + 7, PAGE_H - 8.3);
    doc.text(`Página ${i} de ${total}`, PAGE_W - MARGIN, PAGE_H - 8.3, { align: "right" });
  }
}

const LOGO_ALTURA = 18;
const LOGO_LARGURA_MAX = 45;

/** Logo no cabeçalho, sem esticar: cabe em 45 x 18 mm. Devolve onde o texto ao lado começa. */
export function desenharLogo(doc: JsPDFType, logo: string | undefined): number {
  if (!logo) return MARGIN;
  try {
    const { width, height } = doc.getImageProperties(logo);
    const escala = Math.min(LOGO_LARGURA_MAX / width, LOGO_ALTURA / height);
    const [w, h] = [width * escala, height * escala];
    doc.addImage(logo, MARGIN, 12 + (LOGO_ALTURA - h) / 2, w, h);
    return MARGIN + w + 5;
  } catch {
    // Logo ilegível: segue só com o nome.
    return MARGIN;
  }
}

// Logo da empresa como data URL para o jsPDF. Falha (CORS, 404) devolve undefined e o
// PDF sai só com o nome da empresa.
export async function carregarLogo(url?: string | null): Promise<string | undefined> {
  if (!url) return undefined;
  try {
    const res = await fetch(url);
    if (!res.ok) return undefined;
    const blob = await res.blob();
    if (!/^image\/(png|jpe?g)$/.test(blob.type)) return undefined;
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return undefined;
  }
}

/** "Casa Lima" vira `estimativa-casa-lima.pdf`. */
export function nomeDoPdf(prefixo: string, titulo: string): string {
  const base = titulo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${prefixo}-${base || "obra"}.pdf`;
}
