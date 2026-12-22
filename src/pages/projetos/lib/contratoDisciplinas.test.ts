import { describe, expect, it } from "vitest";
import type { ProjetoDisciplinaDB } from "@/types/projetos";
import { compararComContrato, contarCausas, type CausaRevisao, type RevisaoDoProjeto } from "./contratoDisciplinas";

const disc = (extra: Partial<ProjetoDisciplinaDB> = {}) =>
  ({ id: "d1", nome: "Estrutural", data_fim: "2027-01-15", data_fim_real: null, ...extra }) as ProjetoDisciplinaDB;
const revs = (...causas: (CausaRevisao | null)[]): RevisaoDoProjeto[] =>
  causas.map((causa, i) => ({
    id: `r${i}`,
    disciplinaId: "d1",
    motivo: "m",
    causa,
    solicitadaEm: "2026-11-18",
    concluidaEm: null,
  }));
const texto = (d: ProjetoDisciplinaDB, r: RevisaoDoProjeto[]) => compararComContrato([d], r)[0].situacao.texto;

describe("compararComContrato", () => {
  it("sem limite informado nunca acusa extraescopo", () => {
    expect(texto(disc(), revs("cliente", "cliente", "cliente"))).toBe("Limite não informado");
  });
  it("dentro do limite", () => {
    expect(texto(disc({ revisoes_incluidas: 2 }), revs("cliente", "interno"))).toBe("Dentro do contrato");
  });
  it("passou do limite: pede a causa, depois separa cobrável de não cobrável", () => {
    const d = disc({ revisoes_incluidas: 1 });
    expect(texto(d, revs("cliente", null))).toBe("Definir causa");
    expect(texto(d, revs("interno", "cliente"))).toBe("Além do contrato");
    expect(texto(d, revs("cliente", "interno"))).toBe("Além do contrato, sem cobrança");
  });
  it("prazo depois do combinado aparece mesmo sem revisão", () => {
    expect(texto(disc({ revisoes_incluidas: 1, data_fim_base: "2027-01-10" }), [])).toBe("Prazo mudou");
  });
  it("conta por causa, incluindo as sem causa", () => {
    expect(contarCausas(revs("cliente", "cliente", "terceiro", null))).toEqual({
      cliente: 2,
      interno: 0,
      terceiro: 1,
      sem: 1,
    });
  });
});
