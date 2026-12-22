import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { gerarPlanilha, type LinhaPlanilha } from "./relatorioExport";

/** Fechamento gerencial do mês (SPEC 185). Os números vêm somados do banco; aqui só viram texto. */
type Vencido = { qtd: number; valor: number };
export type ContaNoMes = {
  nome: string;
  situacao: "completo" | "parcial" | "ausente";
  falta_de: string | null;
  falta_ate: string | null;
  a_conferir: number;
};
export type DadosFechamento = {
  mes: string;
  ate: string;
  em_andamento: boolean;
  contas: ContaNoMes[];
  receitas: number;
  despesas: number;
  receitas_anterior: number;
  despesas_anterior: number;
  entrou: number;
  saiu: number;
  sem_categoria: number;
  sem_conta: number;
  receber_vencido: Vencido;
  pagar_vencido: Vencido;
};
export type Fechamento = {
  id: string;
  mes: string;
  versao: number;
  dados: DadosFechamento;
  comentario: string | null;
  gerado_em: string;
  gerado_por_nome: string | null;
};

export const AVISO = "Relatório gerencial. Não é fechamento contábil.";

const n = (qtd: number, um: string, varios: string) => `${qtd} ${qtd === 1 ? um : varios}`;

const nomeMes = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
/** "novembro de 2026" */
export const mesPorExtenso = (mes: string) => nomeMes.format(new Date(`${mes.slice(0, 10)}T00:00:00Z`));

/** Primeiros dias dos últimos meses, do atual para trás. */
export function mesesRecentes(quantos: number, hoje = new Date()): string[] {
  return Array.from({ length: quantos }, (_, i) =>
    new Date(Date.UTC(hoje.getFullYear(), hoje.getMonth() - i, 1)).toISOString().slice(0, 10)
  );
}

export function extratoDaConta(c: ContaNoMes): string {
  if (c.situacao === "ausente") return "Sem extrato no período";
  if (c.situacao === "parcial") return `Sem extrato de ${formatDate(c.falta_de)} a ${formatDate(c.falta_ate)}`;
  return "Extrato completo";
}

/** Tudo que impede dizer que o mês está fechado. Vai para a tela e para o documento, igual. */
export function ressalvas(d: DadosFechamento, moeda: (v: number) => string = formatCurrency): string[] {
  const r: string[] = [];
  if (d.em_andamento) r.push(`Mês em andamento: números até ${formatDate(d.ate)}.`);
  if (!d.contas.length) r.push("Nenhuma conta bancária cadastrada: sem extrato para conferir.");
  for (const c of d.contas) {
    if (c.situacao !== "completo") r.push(`${c.nome}: ${extratoDaConta(c).toLowerCase()}.`);
    if (c.a_conferir) {
      r.push(`${c.nome}: ${n(c.a_conferir, "movimentação", "movimentações")} do extrato a conferir.`);
    }
  }
  const { receber_vencido: rec, pagar_vencido: pag } = d;
  if (rec.qtd) {
    r.push(`${n(rec.qtd, "recebimento vencido", "recebimentos vencidos")} sem baixa (${moeda(rec.valor)}).`);
  }
  if (pag.qtd) r.push(`${n(pag.qtd, "pagamento vencido", "pagamentos vencidos")} sem baixa (${moeda(pag.valor)}).`);
  if (d.sem_conta) r.push(`${n(d.sem_conta, "baixa", "baixas")} sem conta informada.`);
  if (d.sem_categoria) r.push(`${n(d.sem_categoria, "lançamento", "lançamentos")} sem categoria.`);
  return r;
}

export type LinhaResultado = { rotulo: string; mes: number; anterior: number; total?: boolean };
export const resultado = (d: DadosFechamento): LinhaResultado[] => [
  { rotulo: "Receitas", mes: d.receitas, anterior: d.receitas_anterior },
  { rotulo: "Despesas", mes: d.despesas, anterior: d.despesas_anterior },
  {
    rotulo: "Resultado",
    mes: d.receitas - d.despesas,
    anterior: d.receitas_anterior - d.despesas_anterior,
    total: true,
  },
];

const titulo = (f: Fechamento) => `Fechamento de ${mesPorExtenso(f.mes)}, versão ${f.versao}`;
const autoria = (f: Fechamento) =>
  `Gerado em ${formatDateTime(f.gerado_em)}${f.gerado_por_nome ? ` por ${f.gerado_por_nome}` : ""}`;
const arquivo = (f: Fechamento) => `fechamento-${f.mes.slice(0, 7)}-v${f.versao}`;
const mesAnterior = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return mesPorExtenso(new Date(Date.UTC(a, m - 2, 1)).toISOString());
};

export async function exportarExcel(f: Fechamento) {
  const d = f.dados;
  const notas = ressalvas(d);
  const linhas: LinhaPlanilha[] = [
    { celulas: [titulo(f)], negrito: true },
    { celulas: [AVISO] },
    { celulas: [autoria(f)] },
    { celulas: [""] },
    { celulas: ["Ressalvas"], negrito: true },
    ...(notas.length ? notas : ["Nenhuma."]).map((x) => ({ celulas: [x] })),
    ...(f.comentario
      ? [{ celulas: [""] }, { celulas: ["Comentário"], negrito: true }, { celulas: [f.comentario] }]
      : []),
    { celulas: [""] },
    { celulas: ["Resultado por competência", mesPorExtenso(f.mes), mesAnterior(f.mes)], negrito: true },
    ...resultado(d).map((l) => ({ celulas: [l.rotulo, l.mes, l.anterior], negrito: l.total })),
    { celulas: [""] },
    { celulas: ["Caixa do mês", "Valor"], negrito: true },
    { celulas: ["Entrou", d.entrou] },
    { celulas: ["Saiu", d.saiu] },
    { celulas: ["Saldo do mês", d.entrou - d.saiu], negrito: true },
    { celulas: [""] },
    { celulas: ["Conta", "Extrato"], negrito: true },
    ...d.contas.map((c) => ({ celulas: [c.nome, extratoDaConta(c)] })),
  ];
  await gerarPlanilha(linhas, arquivo(f));
}

export async function exportarPdf(f: Fechamento) {
  // jsPDF (+autotable) pesa >300kb: só baixa ao exportar de fato.
  const [{ default: jsPDF }, { default: autoTable }, { INK, MARGIN, PAGE_W, decorarPaginas }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("@/lib/pdfMarca"),
  ]);
  const doc = new jsPDF();
  const largura = PAGE_W - 2 * MARGIN;
  const d = f.dados;
  let y = 18;
  const texto = (t: string, tamanho: number, negrito = false, cinza = false) => {
    doc.setFont("helvetica", negrito ? "bold" : "normal");
    doc.setFontSize(tamanho);
    doc.setTextColor(cinza ? 110 : 26);
    for (const linha of doc.splitTextToSize(t, largura) as string[]) {
      if (y > 272) {
        doc.addPage();
        y = 24;
      }
      doc.text(linha, MARGIN, y);
      y += tamanho * 0.45 + 1;
    }
  };
  const tabela = (head: string[], body: string[][], destaque?: number) => {
    autoTable(doc, {
      head: [head],
      body,
      startY: y + 1,
      margin: { left: MARGIN, right: MARGIN, bottom: 20 },
      theme: "plain",
      headStyles: { textColor: INK, fontStyle: "bold", fontSize: 9 },
      styles: { fontSize: 9, cellPadding: 2, textColor: INK, lineColor: [226, 226, 226], lineWidth: { bottom: 0.2 } },
      didParseCell: ({ section, row, column, cell }) => {
        if (destaque !== undefined && column.index > 0) cell.styles.halign = "right";
        if (section === "body" && row.index === destaque) cell.styles.fontStyle = "bold";
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 9;
  };

  texto(titulo(f), 16, true);
  texto(`${AVISO} ${autoria(f)}.`, 9, false, true);
  y += 4;
  texto("Ressalvas", 11, true);
  const notas = ressalvas(d);
  for (const nota of notas.length ? notas : ["Nenhuma."]) texto(notas.length ? `•  ${nota}` : nota, 10);
  if (f.comentario) {
    y += 4;
    texto("Comentário", 11, true);
    texto(f.comentario, 10);
  }
  y += 5;
  const linhas = resultado(d);
  tabela(
    ["Resultado por competência", mesPorExtenso(f.mes), mesAnterior(f.mes)],
    linhas.map((l) => [l.rotulo, formatCurrency(l.mes), formatCurrency(l.anterior)]),
    linhas.length - 1
  );
  tabela(
    ["Caixa do mês", "Valor"],
    [
      ["Entrou", formatCurrency(d.entrou)],
      ["Saiu", formatCurrency(d.saiu)],
      ["Saldo do mês", formatCurrency(d.entrou - d.saiu)],
    ],
    2
  );
  if (d.contas.length) {
    tabela(
      ["Conta", "Extrato"],
      d.contas.map((c) => [c.nome, extratoDaConta(c)])
    );
  }
  decorarPaginas(doc);
  doc.save(`${arquivo(f)}.pdf`);
}
