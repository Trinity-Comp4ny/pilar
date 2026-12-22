import { describe, expect, it } from "vitest";
import {
  classificar,
  contar,
  motivoDoPar,
  sugestaoDeLancamento,
  totaisDoLote,
  type Candidato,
  type Movimento,
} from "./conciliacao";

const cand = (id: string, distancia: number, extra: Partial<Candidato> = {}): Candidato => ({
  tipo: "despesa",
  id,
  descricao: id,
  data: "2026-11-20",
  em_aberto: true,
  distancia,
  projeto: null,
  contraparte: null,
  ...extra,
});
const mov = (id: string, candidatos: Candidato[], extra: Partial<Movimento> = {}): Movimento => ({
  id,
  data: "2026-11-21",
  descricao: id,
  valor: -100,
  situacao: "aberta",
  motivo: null,
  criou_alvo: false,
  decidido_em: null,
  decidido_por: null,
  alvo: null,
  candidatos,
  ...extra,
});
const estados = (ms: Movimento[]) => classificar(ms).map((l) => l.estado);

describe("classificar", () => {
  it("um candidato só é par pronto, mesmo com a data longe", () => {
    expect(classificar([mov("a", [cand("d1", 20)])])[0]).toMatchObject({ estado: "pronta", par: { id: "d1" } });
  });

  it("entre iguais, a data colada decide; sem ela ou com duas, a pessoa escolhe", () => {
    expect(classificar([mov("a", [cand("d1", 1), cand("d2", 30)])])[0].par?.id).toBe("d1");
    expect(estados([mov("a", [cand("d1", 20), cand("d2", 10)])])).toEqual(["escolher"]);
    expect(estados([mov("a", [cand("d1", 0), cand("d2", 2)])])).toEqual(["escolher"]);
  });

  it("o mesmo lançamento não serve de par pronto para duas movimentações", () => {
    expect(estados([mov("a", [cand("d1", 0)]), mov("b", [cand("d1", 0)])])).toEqual(["escolher", "escolher"]);
  });

  it("sem candidato fica sem par, e o que já foi decidido mantém a decisão", () => {
    const linhas = classificar([
      mov("a", []),
      mov("b", [], { situacao: "conciliada" }),
      mov("c", [], { situacao: "ignorada" }),
      mov("d", [cand("d9", 0)]),
    ]);
    expect(contar(linhas)).toEqual({ pronta: 1, escolher: 0, sem_par: 1, conciliada: 1, ignorada: 1 });
  });
});

describe("textos e totais", () => {
  it("soma entradas e saídas em centavos, separadas", () => {
    const linhas = classificar([
      mov("a", [], { valor: 0.1 }),
      mov("b", [], { valor: 0.2 }),
      mov("c", [], { valor: -7.35 }),
    ]);
    expect(totaisDoLote(linhas)).toEqual({ entra: 0.3, sai: 7.35 });
  });

  it("diz de quem é, de qual projeto e se venceu, vence ou já foi baixado", () => {
    expect(motivoDoPar(cand("x", 1, { projeto: "Horizonte", contraparte: "Ferro e Cia" }), "2026-11-21")).toBe(
      "Ferro e Cia · Horizonte · venceu em 20/11/2026"
    );
    expect(motivoDoPar(cand("x", 1), "2026-11-10")).toBe("vence em 20/11/2026");
    expect(motivoDoPar(cand("x", 1, { em_aberto: false }), "2026-11-21")).toBe("já baixada em 20/11/2026");
    expect(motivoDoPar(cand("x", 1, { tipo: "transferencia" }), "2026-11-21")).toBe("feita em 20/11/2026");
  });

  it("sugere descrição e categoria por regra, sem inventar quando não reconhece", () => {
    const categorias = [
      { id: "c1", nome: "Tarifas bancárias", tipo: "despesa" },
      { id: "c2", nome: "Rendimentos", tipo: "receita" },
    ];
    expect(sugestaoDeLancamento({ descricao: "TARIFA CESTA", valor: -89 }, categorias)).toEqual({
      descricao: "Tarifa bancária",
      categoriaId: "c1",
    });
    expect(sugestaoDeLancamento({ descricao: "RENDIMENTO CDB", valor: 12 }, categorias).categoriaId).toBe("c2");
    expect(sugestaoDeLancamento({ descricao: "PIX MARIA", valor: -10 }, categorias)).toEqual({
      descricao: "PIX MARIA",
      categoriaId: null,
    });
  });
});
