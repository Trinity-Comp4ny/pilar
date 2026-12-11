// Documento da estimativa por escopo para o cliente (SPEC 176, requisito 19). O conteúdo é montado por função
// pura, usada pela prévia na tela e pelo PDF, para os dois dizerem a mesma coisa. Preço unitário e BDI não saem.
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import { BRAND, BRAND_SOFT, decorarPaginas, INK, MARGIN, PAGE_H, PAGE_W } from "@/lib/pdfMarca";
import type { FichaEscopo } from "@/schemas/estimativaEscopo";
import { calcularEscopo } from "./motor";
import { ROTULO_DO_MOTIVO } from "./rotulos";

export interface DadosDoDocumento {
  nome: string;
  clienteNome: string;
  ficha: FichaEscopo;
}

export interface ConteudoDoDocumento {
  titulo: string;
  cliente: string;
  escopo: string;
  etapas: { etapa: string; total: number; servicos: string[] }[];
  total: number;
  premissas: string[];
  exclusoes: string[];
  naoOrcados: string[];
  aviso: string;
}

const mesAno = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export function montarDocumento({ nome, clienteNome, ficha }: DadosDoDocumento): ConteudoDoDocumento {
  const r = calcularEscopo(ficha.linhas, ficha.bdiPct);
  const somadas = r.linhas.filter((l) => l.custo !== null);
  const doSinapi = ficha.linhas.filter((l) => !l.precoInformado && somadas.some((s) => s.id === l.id) && l.codigo);
  const meses = [...new Set(doSinapi.flatMap((l) => (l.mesBase ? [mesAno(l.mesBase)] : [])))].sort();
  const referencia = doSinapi.length
    ? `Preços de referência SINAPI ${ficha.uf}${meses.length ? `, ${meses.join(" e ")}` : ""}.`
    : "";
  const proprios = somadas.length > doSinapi.length ? "Há itens com preço próprio ou cotado pelo escritório." : "";
  return {
    titulo: nome,
    cliente: clienteNome,
    escopo: ficha.descricao.trim(),
    etapas: r.etapas.map((e) => ({
      etapa: e.etapa,
      total: e.total,
      servicos: somadas
        .filter((l) => l.etapa === e.etapa)
        .map((l) => `${l.descricao} (${formatNumber(l.quantidade!)} ${l.unidade})`),
    })),
    total: r.total,
    premissas: somadas.filter((l) => l.origem === "premissa").map((l) => `${l.descricao}: ${l.base}`),
    exclusoes: ficha.exclusoes,
    naoOrcados: r.foraDaSoma.map((l) => `${l.descricao} (${ROTULO_DO_MOTIVO[l.motivo!]})`),
    aviso: ["Esta é uma estimativa e não substitui projeto, sondagem nem orçamento executivo.", referencia, proprios]
      .filter(Boolean)
      .join(" "),
  };
}

export interface MarcaDoEscritorio {
  nome: string;
  logo?: string;
}

export async function gerarDocumentoPdf(c: ConteudoDoDocumento, marca: MarcaDoEscritorio): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const largura = PAGE_W - MARGIN * 2;

  doc.setFillColor(BRAND[0], BRAND[1], BRAND[2]);
  doc.rect(0, 0, PAGE_W, 3, "F");
  let textoX = MARGIN;
  if (marca.logo) {
    try {
      doc.addImage(marca.logo, MARGIN, 12, 18, 18);
      textoX = MARGIN + 23;
    } catch {
      // Logo ilegível: segue só com o nome.
    }
  }
  doc.setTextColor(INK[0], INK[1], INK[2]);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(marca.nome, textoX, 20);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Estimativa de obra", textoX, 26.5);
  doc.setFontSize(9);
  doc.setTextColor(120);
  doc.text(`Emitida em ${formatDate(new Date().toISOString().slice(0, 10))}`, textoX, 32);

  let y = 46;
  const paragrafo = (texto: string, { tamanho = 9.5, negrito = false, cor = 70, depois = 1.5 } = {}) => {
    doc.setFont("helvetica", negrito ? "bold" : "normal");
    doc.setFontSize(tamanho);
    doc.setTextColor(cor);
    for (const linha of doc.splitTextToSize(texto, largura) as string[]) {
      if (y > PAGE_H - 22) {
        doc.addPage();
        y = 24;
      }
      doc.text(linha, MARGIN, y);
      y += tamanho * 0.5;
    }
    y += depois;
  };
  const lista = (titulo: string, itens: string[]) => {
    if (!itens.length) return;
    y += 3;
    paragrafo(titulo, { tamanho: 11, negrito: true, cor: 26 });
    for (const item of itens) paragrafo(`•  ${item}`);
  };

  paragrafo(c.titulo, { tamanho: 14, negrito: true, cor: 26 });
  if (c.cliente) paragrafo(`Para: ${c.cliente}`);
  if (c.escopo) paragrafo(c.escopo, { depois: 4 });

  autoTable(doc, {
    startY: y,
    head: [["Etapa e serviços", { content: "Valor", styles: { halign: "right" } }]],
    // Uma linha para a etapa (com o valor) e outra, menor, para os serviços dela.
    body: c.etapas.flatMap((e) => [
      [
        { content: e.etapa, styles: { fontStyle: "bold", fontSize: 10 } },
        { content: formatCurrency(e.total), styles: { fontStyle: "bold", fontSize: 10 } },
      ],
      [
        {
          content: e.servicos.join("\n"),
          colSpan: 2,
          styles: {
            textColor: 90,
            fontSize: 8.5,
            cellPadding: { top: 0, bottom: 3, left: 2.6, right: 40 },
            lineWidth: { bottom: 0.2 },
          },
        },
      ],
    ]),
    rowPageBreak: "avoid",
    foot: [["Total estimado", { content: formatCurrency(c.total), styles: { halign: "right" } }]],
    showFoot: "lastPage",
    margin: { left: MARGIN, right: MARGIN, bottom: 22 },
    styles: { font: "helvetica", fontSize: 9, textColor: INK, cellPadding: 2.6, lineColor: [230, 230, 226] },
    headStyles: { fillColor: BRAND_SOFT, textColor: INK, fontStyle: "bold" },
    footStyles: { fillColor: BRAND_SOFT, textColor: INK, fontStyle: "bold", fontSize: 11 },
    columnStyles: { 1: { halign: "right", cellWidth: 38 } },
    theme: "plain",
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;

  lista("Premissas consideradas", c.premissas);
  lista("Não está incluído", c.exclusoes);
  lista("Ainda não orçado", c.naoOrcados);
  y += 4;
  paragrafo(c.aviso, { tamanho: 8.5, cor: 110 });

  decorarPaginas(doc);
  return doc.output("blob");
}

export function nomeDoArquivo(titulo: string): string {
  const base = titulo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `estimativa-${base || "obra"}.pdf`;
}
