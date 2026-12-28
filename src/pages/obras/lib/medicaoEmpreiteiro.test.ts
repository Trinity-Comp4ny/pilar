import { describe, expect, it } from "vitest";
import {
  chaveDoServico,
  conferirMedicao,
  lerQuantidade,
  quantidadeSugerida,
  servicosDoDiario,
  type MedicaoEmpreiteiro,
} from "./medicaoEmpreiteiro";

const diario = [
  { item: "Reboco interno", unidade: "m²", quantidade: 40, data: "2026-12-10" },
  { item: "reboco  INTERNO ", unidade: "M2", quantidade: 22, data: "2026-12-20" },
  { item: "Reboco interno", unidade: "m²", quantidade: 10, data: "2026-12-27" },
  { item: "Pintura", unidade: "m²", quantidade: 5, data: "2026-12-10" },
];
const medicao = (p: Partial<MedicaoEmpreiteiro>): MedicaoEmpreiteiro => ({
  id: "m1",
  fornecedor_id: "f1",
  obra_frente_id: null,
  servico: "Reboco interno",
  unidade: "m²",
  medido_ate: "2026-12-20",
  quantidade_cobrada: 80,
  valor_unitario: 25,
  quantidade_aprovada: null,
  quantidade_diario: null,
  lancamento_id: null,
  ...p,
});

describe("conferirMedicao", () => {
  it("soma o diário só até a data e diz quanto foi cobrado a mais", () => {
    expect(conferirMedicao(medicao({}), diario, [])).toEqual({ medido: 62, jaAprovado: 0, saldo: 62, aMais: 18 });
  });

  it("desconta o que já foi aprovado, menos ela mesma e as pendentes", () => {
    const todas = [
      medicao({ id: "m1", quantidade_aprovada: 9, lancamento_id: "l9" }),
      medicao({ id: "m2", quantidade_aprovada: 50, lancamento_id: "l2", fornecedor_id: "outro" }),
      medicao({ id: "m3", quantidade_cobrada: 7 }),
    ];
    expect(conferirMedicao(medicao({ quantidade_cobrada: 12 }), diario, todas)).toEqual({
      medido: 62,
      jaAprovado: 50,
      saldo: 12,
      aMais: 0,
    });
  });

  it("aprovado acima do diário não vira saldo negativo", () => {
    const todas = [medicao({ id: "m2", quantidade_aprovada: 70, lancamento_id: "l2" })];
    expect(conferirMedicao(medicao({ quantidade_cobrada: 5 }), diario, todas)).toMatchObject({ saldo: 0, aMais: 5 });
  });

  it("não compara o que o diário não mediu", () => {
    expect(conferirMedicao(medicao({ servico: "Forro" }), diario, [])).toBeNull();
    expect(conferirMedicao(medicao({ unidade: "m" }), diario, [])).toBeNull();
    expect(conferirMedicao(medicao({ medido_ate: "2026-12-01" }), diario, [])).toBeNull();
  });
});

it("sugere o menor entre o cobrado e o diário", () => {
  const base = { medido: 62, jaAprovado: 0, aMais: 0 };
  expect(quantidadeSugerida(80, { ...base, saldo: 62 })).toBe(62);
  expect(quantidadeSugerida(30, { ...base, saldo: 62 })).toBe(30);
  expect(quantidadeSugerida(30, { ...base, saldo: 0 })).toBeNull();
  expect(quantidadeSugerida(30, null)).toBe(30);
});

it("lista cada serviço do diário uma vez", () => {
  expect(servicosDoDiario(diario)).toEqual([
    { servico: "Pintura", unidade: "m²" },
    { servico: "Reboco interno", unidade: "m²" },
  ]);
  expect(chaveDoServico("Concreto", "m³")).toBe(chaveDoServico(" concreto", "M3"));
});

it.each([
  ["62,5", 62.5],
  ["1.200,5", 1200.5],
  ["62.5", 62.5],
  ["", null],
  ["0", null],
  [",", null],
])("lê a quantidade %s", (texto, esperado) => expect(lerQuantidade(texto)).toBe(esperado));
