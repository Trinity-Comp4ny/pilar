import { describe, expect, it } from "vitest";
import {
  liquidoDaVenda,
  montarLinhasAgrupadas,
  rotuloDaSemana,
  semTaxaDaVenda,
  separarPorSemana,
  situacaoDoLancamento,
} from "./lancamentosRows";
import type { Lancamento } from "../hooks/useLancamentosUnified";

// BEZ-442: ao expandir um plano parcelado, as parcelas de outros meses precisam aparecer,
// senão só a do mês fica visível e as demais não podem ser editadas.

const parcela = (id: string, numero: number, status = "Pendente", grupo = "g1"): Lancamento =>
  ({
    id,
    tipo: "receita",
    descricao: `Honorários (${numero}/4)`,
    valor: 1000,
    status,
    data_vencimento: `2026-${String(7 + numero).padStart(2, "0")}-10`,
    parcela_numero: numero,
    parcela_total: 4,
    grupo_parcela: grupo,
  }) as Lancamento;

const avulso = {
  id: "x",
  tipo: "despesa",
  descricao: "Café",
  valor: 10,
  status: "Pago",
  grupo_parcela: null,
} as Lancamento;

const plano = new Map([["g1", [1, 2, 3, 4].map((n) => parcela(`p${n}`, n, n < 3 ? "Recebido" : "Pendente"))]]);

describe("montarLinhasAgrupadas", () => {
  it("só a parcela do período: o grupo recolhido resume e não lista filhos", () => {
    const linhas = montarLinhasAgrupadas([parcela("p4", 4)], new Set(), plano);
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({ kind: "group", groupId: "g1" });
  });

  it("expandido, mostra o plano inteiro em ordem, inclusive as parcelas de outros meses", () => {
    const linhas = montarLinhasAgrupadas([parcela("p4", 4)], new Set(["g1"]), plano);
    const filhos = linhas.filter((l) => l.kind === "item").map((l) => (l.kind === "item" ? l.data.id : ""));
    expect(filhos).toEqual(["p1", "p2", "p3", "p4"]);
  });

  it("a parcela do período não duplica com a cópia do plano", () => {
    const linhas = montarLinhasAgrupadas([parcela("p3", 3), parcela("p4", 4)], new Set(["g1"]), plano);
    expect(linhas.filter((l) => l.kind === "item")).toHaveLength(4);
  });

  it("sem o plano carregado ainda, expande só com o que está no período", () => {
    const linhas = montarLinhasAgrupadas([parcela("p4", 4)], new Set(["g1"]));
    expect(linhas.filter((l) => l.kind === "item")).toHaveLength(1);
  });

  it("lançamento avulso segue como linha comum, na ordem original", () => {
    const linhas = montarLinhasAgrupadas([avulso, parcela("p4", 4)], new Set(), plano);
    expect(linhas.map((l) => l.kind)).toEqual(["item", "group"]);
  });

  it("dois planos viram dois grupos", () => {
    const linhas = montarLinhasAgrupadas([parcela("p4", 4), parcela("q2", 2, "Pendente", "g2")], new Set());
    expect(linhas.filter((l) => l.kind === "group").map((l) => (l.kind === "group" ? l.groupId : ""))).toEqual([
      "g1",
      "g2",
    ]);
  });
});

describe("separarPorSemana", () => {
  const HOJE = new Date(2026, 11, 22, 23, 30);

  it("dá nome às semanas vizinhas e data às outras", () => {
    expect(rotuloDaSemana("2026-12-27", HOJE)).toBe("Esta semana");
    expect(rotuloDaSemana("2026-12-28", HOJE)).toBe("Próxima semana");
    expect(rotuloDaSemana("2026-12-20", HOJE)).toBe("Semana passada");
    expect(rotuloDaSemana("2026-11-05", HOJE)).toBe("Semana de 02/11/2026");
    expect(rotuloDaSemana(null, HOJE)).toBe("Sem data");
  });

  it("usa a data do pagamento quando houve e não separa a parcela aberta dentro do grupo", () => {
    const pago = { ...avulso, data_vencimento: "2026-11-01", data_efetivacao: "2026-12-22" };
    const linhas = separarPorSemana(
      [
        { kind: "item", data: pago, isChild: false },
        { kind: "group", groupId: "g1", items: [parcela("p4", 4)] },
        { kind: "item", data: parcela("p1", 1), isChild: true },
      ],
      HOJE
    );
    expect(linhas.map((l) => (l.kind === "semana" ? l.rotulo : l.kind))).toEqual([
      "Esta semana",
      "item",
      "Semana de 09/11/2026",
      "group",
      "item",
    ]);
  });
});

describe("situacaoDoLancamento", () => {
  const de = (p: Partial<Lancamento>) => situacaoDoLancamento({ ...avulso, ...p } as Lancamento).rotulo;

  it("diz o que falta em vez de Pendente", () => {
    const futuro = { status: "Pendente", data_vencimento: "2999-01-01" };
    expect(de({})).toBe("Pago");
    expect(de(futuro)).toBe("A pagar");
    expect(de({ ...futuro, tipo: "receita" })).toBe("A receber");
    expect(de({ ...futuro, tipo: "transferencia" })).toBe("Pendente");
    expect(de({ status: "Pendente", data_vencimento: "2020-01-01" })).toBe("Atrasado");
    expect(de({ ...futuro, status: "Cancelado" })).toBe("Cancelado");
  });
});

describe("venda no cartão (SPEC 212)", () => {
  const venda = { ...avulso, id: "v", tipo: "receita", valor: 1000.1, taxa_maquininha: 35 } as Lancamento;
  const taxa = { ...avulso, id: "t", taxa_de_receita_id: "v" } as Lancamento;

  it("o líquido é o valor sem a taxa, e só existe em venda com taxa", () => {
    expect(liquidoDaVenda(venda)).toBe(965.1);
    expect(liquidoDaVenda({ ...venda, taxa_maquininha: null })).toBeNull();
    expect(liquidoDaVenda(taxa)).toBeNull();
  });

  it("na exclusão em lote, a taxa sai da lista só quando a venda também foi marcada", () => {
    expect(semTaxaDaVenda([venda, taxa, avulso])).toEqual([venda, avulso]);
    expect(semTaxaDaVenda([taxa])).toEqual([taxa]);
  });
});
