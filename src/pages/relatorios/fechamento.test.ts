import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PizZip from "pizzip";
import {
  exportarExcel,
  exportarPdf,
  mesesRecentes,
  mesPorExtenso,
  ressalvas,
  resultado,
  type DadosFechamento,
  type Fechamento,
} from "./fechamento";

const pdfs = vi.hoisted(() => [] as string[]);
// No Node o save() do jsPDF grava arquivo em disco: aqui só guarda o nome.
vi.mock("jspdf", async (original) => {
  const { default: Real } = await original<typeof import("jspdf")>();
  return {
    default: function () {
      const doc = new Real();
      doc.save = ((nome: string) => void pdfs.push(nome)) as unknown as typeof doc.save;
      return doc;
    },
  };
});

const limpo: DadosFechamento = {
  mes: "2026-11-01",
  ate: "2026-11-30",
  em_andamento: false,
  contas: [{ nome: "Bradesco", situacao: "completo", falta_de: null, falta_ate: null, a_conferir: 0 }],
  receitas: 1000,
  despesas: 400.1,
  receitas_anterior: 500,
  despesas_anterior: 700,
  entrou: 900,
  saiu: 300,
  sem_categoria: 0,
  sem_conta: 0,
  receber_vencido: { qtd: 0, valor: 0 },
  pagar_vencido: { qtd: 0, valor: 0 },
};
const comTudo: DadosFechamento = {
  ...limpo,
  ate: "2026-11-20",
  em_andamento: true,
  contas: [
    { nome: "Itaú", situacao: "ausente", falta_de: "2026-11-01", falta_ate: "2026-11-20", a_conferir: 0 },
    { nome: "Bradesco", situacao: "parcial", falta_de: "2026-11-10", falta_ate: "2026-11-20", a_conferir: 1 },
  ],
  sem_categoria: 2,
  sem_conta: 1,
  receber_vencido: { qtd: 2, valor: 300 },
  pagar_vencido: { qtd: 1, valor: 50 },
};
const versao = (dados: DadosFechamento, extra: Partial<Fechamento> = {}): Fechamento => ({
  id: "f1",
  mes: "2026-11-01",
  versao: 2,
  dados,
  comentario: null,
  gerado_em: "2026-12-01T12:05:00Z",
  gerado_por_nome: null,
  ...extra,
});

describe("ressalvas", () => {
  it("mês coberto e conferido não tem nenhuma", () => expect(ressalvas(limpo)).toEqual([]));

  it("diz tudo que falta, sem completar o que não recebeu", () => {
    const moeda = (v: number) => `R$ ${v}`;
    expect(ressalvas(comTudo, moeda)).toEqual([
      "Mês em andamento: números até 20/11/2026.",
      "Itaú: sem extrato no período.",
      "Bradesco: sem extrato de 10/11/2026 a 20/11/2026.",
      "Bradesco: 1 movimentação do extrato a conferir.",
      "2 recebimentos vencidos sem baixa (R$ 300).",
      "1 pagamento vencido sem baixa (R$ 50).",
      "1 baixa sem conta informada.",
      "2 lançamentos sem categoria.",
    ]);
    expect(ressalvas({ ...limpo, contas: [] })[0]).toContain("Nenhuma conta bancária");
  });
});

it("resultado e meses, inclusive na virada do ano", () => {
  expect(resultado(limpo)[2]).toMatchObject({ mes: 599.9, anterior: -200, total: true });
  expect(mesesRecentes(3, new Date(2027, 0, 31))).toEqual(["2027-01-01", "2026-12-01", "2026-11-01"]);
  expect(mesPorExtenso("2026-11-01")).toBe("novembro de 2026");
});

describe("documento", () => {
  let baixado: { nome: string; blob?: Blob };
  beforeEach(() => {
    baixado = { nome: "" };
    vi.stubGlobal(
      "URL",
      Object.assign(URL, {
        createObjectURL: (b: Blob) => {
          baixado.blob = b;
          return "blob:x";
        },
        revokeObjectURL: vi.fn(),
      })
    );
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      baixado.nome = this.download;
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  const planilha = async () => {
    const buffer = await new Promise<ArrayBuffer>((ok) => {
      const r = new FileReader();
      r.onload = () => ok(r.result as ArrayBuffer);
      r.readAsArrayBuffer(baixado.blob!);
    });
    return new PizZip(buffer).file("xl/worksheets/sheet1.xml")!.asText();
  };

  it("planilha leva aviso, ressalvas, comentário e valores numéricos", async () => {
    await exportarExcel(versao(comTudo, { comentario: "Acompanhar <parcela>", gerado_por_nome: "Ana" }));
    const xml = await planilha();
    expect(baixado.nome).toBe("fechamento-2026-11-v2.xlsx");
    expect(xml).toContain("Não é fechamento contábil");
    expect(xml).toContain("Itaú: sem extrato no período.");
    expect(xml).toContain("Acompanhar &lt;parcela&gt;");
    expect(xml).toContain("por Ana");
    expect(xml).toContain("<v>599.9</v>");
  });

  it("sem ressalva, diz que não há", async () => {
    await exportarExcel(versao(limpo));
    expect(await planilha()).toContain("Nenhuma.");
  });

  it("PDF sai com e sem ressalvas, mesmo com comentário longo", async () => {
    const longo = versao(comTudo, { comentario: "linha\n".repeat(80), gerado_por_nome: "Ana" });
    for (const f of [longo, versao({ ...limpo, contas: [] }), versao(limpo)]) await exportarPdf(f);
    expect(pdfs).toEqual(Array(3).fill("fechamento-2026-11-v2.pdf"));
  });
});
