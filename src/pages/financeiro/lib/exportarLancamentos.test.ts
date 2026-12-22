import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultFilters } from "../components/lancamentosFilters";
import type { Lancamento } from "../hooks/useLancamentosUnified";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));

import { buscarParaExportar, exportarLancamentos, montarPlanilha } from "./exportarLancamentos";

const lanc = (p: Partial<Lancamento> = {}) =>
  ({
    id: "l1",
    tipo: "despesa",
    data_vencimento: "2020-03-01",
    data_efetivacao: "2020-03-02",
    data_competencia: null,
    descricao: "=SOMA(A1)",
    valor: 1234.5,
    status: "Pago",
    conta_nome: "Itaú PJ",
    parcela_numero: 2,
    parcela_total: 4,
    juros: 0,
    ...p,
  }) as Lancamento;

beforeEach(() => rpc.mockReset());

describe("exportar lançamentos", () => {
  it("busca todas as páginas do filtro, não só a que está na tela", async () => {
    rpc
      .mockResolvedValueOnce({ data: Array.from({ length: 1000 }, () => lanc()), error: null })
      .mockResolvedValueOnce({ data: [lanc()], error: null });
    const todos = await buscarParaExportar({ ...defaultFilters, periodo: "tudo", tipo: "despesa" });
    expect(todos).toHaveLength(1001);
    expect(rpc.mock.calls.map(([, a]) => [a.p_tipo, a.p_limit, a.p_offset])).toEqual([
      ["despesa", 1000, 0],
      ["despesa", 1000, 1000],
    ]);
  });

  it("erro numa página não gera arquivo pela metade", async () => {
    rpc.mockResolvedValue({ data: null, error: new Error("caiu") });
    await expect(exportarLancamentos(defaultFilters, "x.xlsx")).rejects.toThrow("caiu");
  });

  it("nada no filtro devolve zero", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await exportarLancamentos(defaultFilters, "x.xlsx")).toBe(0);
  });

  it("no arquivo, data e valor são número formatado, e texto com = não vira fórmula", async () => {
    const { XLSX, livro } = await montarPlanilha([
      lanc(),
      lanc({ status: "Pendente", data_efetivacao: null, data_vencimento: "2099-01-31" }),
      lanc({ status: "Pendente", data_efetivacao: null }),
    ]);
    const lido = XLSX.read(XLSX.write(livro, { type: "array", bookType: "xlsx" }), { type: "array", cellNF: true });
    const folha = lido.Sheets["Lançamentos"];
    const textos = XLSX.utils.sheet_to_json<Record<string, string>>(folha, { raw: false });
    expect(textos[0]).toMatchObject({
      Vencimento: "01/03/2020",
      "Pago ou recebido em": "02/03/2020",
      Tipo: "Despesa",
      Descrição: "=SOMA(A1)",
      Situação: "Pago",
      Parcela: "2 de 4",
    });
    expect(folha.D2.f).toBeUndefined();
    expect(folha.H2).toMatchObject({ t: "n", v: 1234.5 });
    expect(textos.map((t) => t["Situação"])).toEqual(["Pago", "A pagar", "Atrasado"]);
  });
});
