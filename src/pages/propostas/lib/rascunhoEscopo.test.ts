import { describe, expect, it } from "vitest";
import type { DisciplinaLinha } from "./disciplinasCalc";
import { briefingDoLead, juntarAoEscopo, MAX_BRIEFING } from "./rascunhoEscopo";

const linha = (d: Partial<DisciplinaLinha>): DisciplinaLinha => ({
  id: "l1",
  disciplina: "",
  horas_estimadas: 0,
  custo_hora: 0,
  valor_venda: 0,
  ...d,
});
const item = (nome: string, entregaveis: string[] = []) => ({ nome, entregaveis, trecho: "pediu isso" });
const fluxo = [{ ordem: 2, nome: "Elétrica", duracao_dias_uteis: 10, checklist_padrao: [{ texto: "Pontos" }] }];

describe("briefingDoLead", () => {
  it("junta notas e atividades na ordem, sem vazios, dentro do limite", () => {
    expect(briefingDoLead(" Casa ", [{ texto: "Ligou" }, { texto: " " }])).toBe("Casa\n\nLigou");
    expect(briefingDoLead(null, [])).toBe("");
    expect(briefingDoLead("a".repeat(MAX_BRIEFING + 5), [])).toHaveLength(MAX_BRIEFING);
  });
});

describe("juntarAoEscopo", () => {
  it("disciplina do fluxo traz o prazo do escritório; a de fora entra sem prazo; valor sempre em branco", () => {
    const [eletrica, laudo] = juntarAoEscopo([linha({})], [item("eletrica"), item("Laudo", ["ART"])], fluxo);
    expect(eletrica).toMatchObject({ disciplina: "Elétrica", prazo_dias: 10, entregaveis: "Pontos", valor_venda: 0 });
    expect(laudo).toMatchObject({ disciplina: "Laudo", entregaveis: "ART", valor_venda: 0 });
    expect(laudo.prazo_dias).toBeUndefined();
  });

  it("entregável do briefing vale mais que o do fluxo", () => {
    expect(juntarAoEscopo([], [item("Elétrica", ["Unifilar"])], fluxo)[0].entregaveis).toBe("Unifilar");
  });

  it("não mexe no que a pessoa já preencheu nem duplica a disciplina", () => {
    const cheia = linha({ disciplina: "Elétrica", entregaveis: "Meu texto", valor_venda: 900, prazo_dias: 3 });
    expect(juntarAoEscopo([cheia], [item("ELETRICA", ["Outro"])], fluxo)).toEqual([cheia]);
    const semEntregavel = linha({ disciplina: "Elétrica", valor_venda: 900 });
    expect(juntarAoEscopo([semEntregavel], [item("Elétrica", ["Unifilar"])], [])).toEqual([
      { ...semEntregavel, entregaveis: "Unifilar" },
    ]);
  });
});
