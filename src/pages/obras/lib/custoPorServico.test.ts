import { describe, expect, it } from "vitest";
import { montarOrcadoRealizado } from "@/lib/orcadoRealizado";
import { custoDaObra, type Andamento } from "./custoPorServico";

const no = (id: string, parent_id: string | null = null, nivel = "etapa") => ({
  id,
  parent_id,
  nivel,
  nome: id,
  ordem: 1,
  created_at: id,
});

function calcular(
  nos: ReturnType<typeof no>[],
  previsto: Record<string, number>,
  gasto: Record<string, number>,
  andamento: Record<string, [number, number]>,
  { sem = 0, obra = [0, 0] as [number, number] } = {}
) {
  const mapa = new Map<string, Andamento>(
    Object.entries(andamento).map(([id, [concluidas, total]]) => [id, { concluidas, total }])
  );
  return custoDaObra(montarOrcadoRealizado(nos, new Map(Object.entries(previsto)), gasto, sem), mapa, {
    concluidas: obra[0],
    total: obra[1],
  });
}

describe("custoDaObra", () => {
  it("projeta cada serviço pelo próprio ritmo e soma no total, com o que mais estoura na frente", () => {
    const r = calcular(
      [no("fundacao"), no("alvenaria"), no("pintura")],
      { fundacao: 40000, alvenaria: 50000, pintura: 40000 },
      { fundacao: 39200, alvenaria: 40500 },
      { fundacao: [2, 2], alvenaria: [7, 10], pintura: [0, 3] }
    );
    expect(r.servicos.map((s) => [s.id, s.base, s.avanco, s.gastoPct, s.projetado])).toEqual([
      ["alvenaria", "projetada", 70, 81, 57857],
      ["pintura", "sem_gasto", 0, 0, 40000],
      ["fundacao", "pronta", 100, 98, 39200],
    ]);
    expect(r.projecao).toEqual({ projetado: 137057, desvio: 7057, extrapolada: true });
    expect(r.foraDosServicos).toBe(0);
  });

  it("sem ritmo vale o previsto, ou o gasto quando já passou dele", () => {
    const r = calcular(
      [no("a"), no("b"), no("c")],
      { a: 100, b: 100, c: 100 },
      { a: 150, b: 30, c: 120 },
      { a: [0, 5], c: [0, 0] }
    );
    expect(r.servicos.map((s) => [s.id, s.base, s.avanco, s.projetado])).toEqual([
      ["a", "inicio", 0, 150],
      ["c", "sem_tarefas", null, 120],
      ["b", "sem_tarefas", null, 100],
    ]);
    expect(r.projecao).toEqual({ projetado: 370, desvio: 70, extrapolada: false });
  });

  it("serviço pronto sem despesa lançada não termina em zero", () => {
    const r = calcular([no("a")], { a: 100 }, {}, { a: [3, 3] }, { obra: [3, 3] });
    expect(r.servicos[0]).toMatchObject({ base: "sem_gasto", projetado: 100 });
    expect(r.projecao?.projetado).toBe(100);
  });

  it("despesa solta usa primeiro o saldo dos serviços sem ritmo; só o que passar é custo a mais", () => {
    const com = (sem: number) =>
      calcular([no("a"), no("b")], { a: 100, b: 100 }, { a: 30 }, { a: [0, 2] }, { sem, obra: [0, 2] }).projecao;
    expect(com(4)).toEqual({ projetado: 200, desvio: 0, extrapolada: false });
    expect(com(170)?.desvio).toBe(0);
    expect(com(180)?.desvio).toBe(10);
  });

  it("gasto em serviço sem previsto é custo a mais, mesmo com saldo nos outros", () => {
    const r = calcular([no("a"), no("b")], { a: 100 }, { b: 7 }, { a: [0, 2] });
    expect(r.projecao?.desvio).toBe(7);
  });

  it("sem saldo para absorver, soma a despesa solta e a de serviço sem previsto", () => {
    const r = calcular([no("a"), no("b")], { a: 100 }, { a: 50, b: 7 }, { a: [1, 2] }, { sem: 5 });
    expect(r.servicos).toHaveLength(1);
    expect(r.foraDosServicos).toBe(12);
    expect(r.projecao?.projetado).toBe(112);
  });

  it("desce até o nível do previsto; valor próprio diferente da soma vale no pai", () => {
    const nos = [no("fase", null, "fase"), no("a", "fase"), no("b", "fase")];
    expect(calcular(nos, { a: 10, b: 20 }, {}, {}).servicos.map((s) => s.id)).toEqual(["a", "b"]);
    expect(calcular(nos, { fase: 30, a: 10, b: 20 }, {}, {}).servicos.map((s) => s.id)).toEqual(["a", "b"]);
    const proprio = calcular(nos, { fase: 50, a: 10, b: 20 }, { a: 8, fase: 2 }, {});
    expect(proprio.servicos).toMatchObject([{ id: "fase", previsto: 50, realizado: 10 }]);
    expect(proprio.foraDosServicos).toBe(0);
  });

  it("tarefas fora dos serviços: usa o ritmo da obra inteira", () => {
    const r = calcular([no("a")], { a: 1000 }, { a: 600 }, {}, { obra: [1, 2] });
    expect(r.projecao).toEqual({ projetado: 1200, desvio: 200, extrapolada: true });
  });

  it("sem previsto não projeta", () => {
    expect(calcular([no("a")], {}, { a: 10 }, {})).toMatchObject({ servicos: [], projecao: null });
  });
});
