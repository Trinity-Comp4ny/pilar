// PDF do passaporte da obra (SPEC 221). Recebe o conteúdo pronto (conteudo.ts) e as fotos já em JPEG.
import type { jsPDF as JsPDFType } from "jspdf";
import { formatDate } from "@/lib/format";
import { decorarPaginas, desenharLogo, INK, MARGIN, PAGE_H, PAGE_W } from "@/lib/pdfMarca";
import {
  caixaDoPavimento,
  deitar,
  nomeSalvo,
  pavimentoComPlanta,
  textoQueCabe,
  type Planta,
  type PlantaPavimento,
} from "@/pages/obras/lib/planta";
import { SOBRE_O_DOCUMENTO, type ConteudoPassaporte, type GrupoDeFotos } from "./conteudo";

export interface FotoPronta {
  dataUrl: string;
  largura: number;
  altura: number;
}

export interface PlantaDoPdf {
  planta: Planta;
  lidaEm: string | null;
  nomes: Parameters<typeof nomeSalvo>[0];
}

export interface EntradaDoPdf {
  conteudo: ConteudoPassaporte;
  escritorio: { nome: string; logo?: string };
  fotos: Map<string, FotoPronta>;
  /** Já cortada na proporção da faixa da capa. */
  capa: FotoPronta | null;
  planta: PlantaDoPdf | null;
}

const LARGURA = PAGE_W - MARGIN * 2;
const FIM = PAGE_H - 22;
const CINZA = 110;
const ALTURA_DA_FOTO = 44;
const ALTURA_DA_CAPA = 86;
const PT = 0.3528;

/** Desenha o pavimento dentro da largura e altura dadas. Devolve a altura que usou. */
function desenharPavimento(
  doc: JsPDFType,
  original: PlantaPavimento,
  nomes: PlantaDoPdf["nomes"],
  y: number,
  alturaMax: number
): number {
  // O nome salvo é achado pela posição original; só depois a planta gira.
  const p = deitar({
    ...original,
    comodos: original.comodos.map((c) => ({ ...c, n: nomeSalvo(nomes, original.nome, c)?.nome ?? c.n })),
  });
  const c = caixaDoPavimento(p);
  const k = Math.min(LARGURA / c.w, alturaMax / c.h);
  const x0 = MARGIN + (LARGURA - c.w * k) / 2;
  const px = (x: number) => x0 + (x - c.x) * k;
  const py = (v: number) => y + (v - c.y) * k;
  const dentro = (x: number, v: number) => x >= c.x && x <= c.x + c.w && v >= c.y && v <= c.y + c.h;

  doc.setFillColor(244, 244, 241);
  for (const amb of p.comodos)
    for (const anel of amb.poly ?? []) {
      if (anel.length < 3 || !anel.every(([x, v]) => dentro(x, v))) continue;
      const passos = anel.slice(1).map(([x, v], i) => [(x - anel[i][0]) * k, (v - anel[i][1]) * k]);
      doc.lines(passos, px(anel[0][0]), py(anel[0][1]), [1, 1], "F", true);
    }
  doc.setDrawColor(INK[0], INK[1], INK[2]);
  doc.setLineWidth(0.15);
  for (const [xa, ya, xb, yb] of p.base) {
    if (dentro(xa, ya) && dentro(xb, yb)) doc.line(px(xa), py(ya), px(xb), py(yb));
  }
  doc.setFont("helvetica", "normal");
  doc.setTextColor(INK[0], INK[1], INK[2]);
  for (const amb of p.comodos) {
    const cabe = textoQueCabe(amb, 3 / k);
    if (!cabe) continue;
    doc.setFontSize((cabe.tamanho * k) / PT);
    doc.text(amb.n, px(amb.x), py(amb.y), { align: "center", baseline: "middle" });
  }
  return c.h * k;
}

export async function gerarPassaportePdf({
  conteudo: c,
  escritorio,
  fotos,
  capa,
  planta,
}: EntradaDoPdf): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  let y = 0;

  const novaPagina = () => {
    doc.addPage();
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(CINZA);
    doc.text((doc.splitTextToSize(c.nome, LARGURA - 20) as string[])[0], MARGIN, 14);
    y = 30;
  };
  const caber = (altura: number) => {
    if (y + altura > FIM) novaPagina();
  };
  const escrever = (texto: string, { tamanho = 9.5, negrito = false, cor = INK[0], depois = 1.5 } = {}) => {
    doc.setFont("helvetica", negrito ? "bold" : "normal");
    doc.setFontSize(tamanho);
    const linhas = doc.splitTextToSize(texto, LARGURA) as string[];
    for (const linha of linhas) {
      caber(tamanho * PT);
      // novaPagina muda a fonte: repõe antes de escrever.
      doc.setFont("helvetica", negrito ? "bold" : "normal");
      doc.setFontSize(tamanho);
      doc.setTextColor(cor);
      doc.text(linha, MARGIN, y);
      y += tamanho * PT * 1.35;
    }
    y += depois;
  };
  /** Título de seção não fica sozinho no pé da página. */
  const secao = (titulo: string, tamanho = 11) => {
    y += tamanho > 11 ? 8 : 5;
    caber(tamanho > 11 ? 34 : 26);
    escrever(titulo, { tamanho, negrito: true, depois: tamanho > 11 ? 2 : 0.5 });
  };
  const tabela = (corpo: string[][], larguras: number[], cabecalho?: string[]) => {
    autoTable(doc, {
      startY: y,
      head: cabecalho ? [cabecalho] : undefined,
      body: corpo.map((linha) => linha.map((v) => v || (cabecalho ? "Não informado" : ""))),
      margin: { left: MARGIN, right: MARGIN, top: 24, bottom: 24 },
      theme: "plain",
      rowPageBreak: "avoid",
      styles: {
        font: "helvetica",
        fontSize: 9.5,
        textColor: INK,
        cellPadding: { top: 2.2, bottom: 2.2, left: 0, right: 3 },
        lineColor: [230, 230, 226],
        lineWidth: { bottom: 0.2 },
      },
      headStyles: { fontStyle: "normal", fontSize: 8.5, textColor: CINZA },
      columnStyles: Object.fromEntries(larguras.map((l, i) => [i, { cellWidth: LARGURA * l }])),
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 3;
  };
  // Mesma altura, largura pela proporção: a foto técnica sai inteira, sem corte.
  const grupoDeFotos = (g: GrupoDeFotos) => {
    let x = MARGIN;
    caber(ALTURA_DA_FOTO + 8);
    for (const path of g.paths) {
      const f = fotos.get(path);
      if (!f) throw new Error("Foto do passaporte sem arquivo");
      const largura = Math.min(LARGURA, (ALTURA_DA_FOTO * f.largura) / f.altura);
      const altura = (largura * f.altura) / f.largura;
      if (x > MARGIN && x + largura > MARGIN + LARGURA + 0.1) {
        x = MARGIN;
        y += ALTURA_DA_FOTO + 2;
        caber(ALTURA_DA_FOTO + 8);
      }
      doc.addImage(f.dataUrl, "JPEG", x, y, largura, altura);
      x += largura + 2;
    }
    y += ALTURA_DA_FOTO + 5;
    const legenda = [g.legenda, g.data].filter(Boolean).join(" · ");
    if (legenda) escrever(legenda, { tamanho: 9, depois: 3 });
  };

  // Capa
  doc.setTextColor(INK[0], INK[1], INK[2]);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(escritorio.nome, desenharLogo(doc, escritorio.logo), 22.5);
  y = 48;
  escrever("Passaporte da obra", { tamanho: 10, cor: CINZA, depois: 6 });
  escrever(c.nome, { tamanho: 23, negrito: true, depois: 0 });
  if (c.situacao) escrever(c.situacao, { cor: CINZA, depois: 2 });
  if (capa) {
    doc.addImage(capa.dataUrl, "JPEG", MARGIN, y, LARGURA, ALTURA_DA_CAPA);
    y += ALTURA_DA_CAPA + 4;
  }
  y += 3;
  doc.setDrawColor(230, 230, 226);
  doc.setLineWidth(0.2);
  doc.line(MARGIN, y, MARGIN + LARGURA, y);
  c.numeros.forEach((n, i) => {
    const x = MARGIN + (LARGURA / 3) * i;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.setTextColor(INK[0], INK[1], INK[2]);
    doc.text(String(n.valor), x, y + 10);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(CINZA);
    doc.text(n.rotulo, x, y + 15);
  });
  y += 20;
  doc.line(MARGIN, y, MARGIN + LARGURA, y);
  y += 4;
  if (c.quemFez.length) {
    secao("Quem fez");
    tabela(c.quemFez, [0.35, 0.65]);
  }

  // Uma página por ambiente
  for (const a of c.ambientes) {
    novaPagina();
    escrever(a.nome, { tamanho: 17, negrito: true, depois: 0 });
    if (a.detalhe) escrever(a.detalhe, { cor: CINZA });
    if (a.fotos.length) {
      y += 5;
      caber(ALTURA_DA_FOTO + 16);
      escrever("O que ficou dentro da parede", { tamanho: 11, negrito: true, depois: 0 });
      a.fotos.forEach(grupoDeFotos);
    }
    if (a.materiais.length) {
      secao("Materiais usados");
      tabela(a.materiais, [0.22, 0.42, 0.36], ["Onde", "Material", "Marca e referência"]);
    }
    if (a.garantias.length) {
      secao("Garantias");
      tabela(a.garantias, [0.42, 0.33, 0.25]);
    }
    if (a.observacoes) {
      secao("Observações");
      escrever(a.observacoes);
    }
  }

  if (c.garantias.length || c.manutencao.length) novaPagina();
  if (c.garantias.length) {
    y -= 8;
    secao("Garantias", 17);
    tabela(c.garantias, [0.34, 0.24, 0.25, 0.17], ["Item", "Ambiente", "Quem responde", "Vale até"]);
  }
  if (c.manutencao.length) {
    if (!c.garantias.length) y -= 8;
    secao("Manutenção", 17);
    tabela(c.manutencao, [0.48, 0.26, 0.26], ["O que fazer", "Onde", "Quando"]);
  }

  novaPagina();
  const pavimentos = planta?.planta.pavs.filter(pavimentoComPlanta) ?? [];
  if (planta && pavimentos.length) {
    escrever("Planta", { tamanho: 17, negrito: true, depois: 0 });
    escrever(`Última planta lida pela Pilar${planta.lidaEm ? `, enviada em ${formatDate(planta.lidaEm)}` : ""}`, {
      cor: CINZA,
    });
    for (const p of pavimentos) {
      caber(110);
      if (pavimentos.length > 1) {
        y += 3;
        escrever(p.nome, { negrito: true, depois: 0 });
      }
      y += desenharPavimento(doc, p, planta.nomes, y, 100) + 3;
    }
  }
  if (c.semRegistro.length) {
    secao("Sem registro");
    escrever(`${c.semRegistro.join(", ")}: nada informado pelo escritório.`);
  }
  secao("Sobre este documento");
  escrever(SOBRE_O_DOCUMENTO, { cor: CINZA });

  decorarPaginas(doc);
  return doc.output("blob");
}
