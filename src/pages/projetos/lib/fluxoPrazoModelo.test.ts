import { describe, expect, it } from "vitest";
import { calcularPrazoModeloFluxo, type DisciplinaModeloPrazo } from "./fluxoPrazoModelo";

function disciplina(key: string, ordem: number, dias?: number, dependeDe?: string[]): DisciplinaModeloPrazo {
  return { key, nome: key, ordem, duracao_dias_uteis: dias, dependeDe };
}

describe("calcularPrazoModeloFluxo", () => {
  it("calcula prazo pelo caminho mais longo, não pela soma das disciplinas", () => {
    const r = calcularPrazoModeloFluxo([
      disciplina("briefing", 1, 2),
      disciplina("arquitetura", 2, 10),
      disciplina("estrutura", 2, 6),
      disciplina("entrega", 3, 3),
    ]);

    expect(r.estado).toBe("completo");
    expect(r.duracaoTotalDiasUteis).toBe(15);
    expect(r.caminhoCritico).toEqual(["briefing", "arquitetura", "entrega"]);
    expect(r.disciplinas[2]).toEqual({
      key: "estrutura",
      duracaoDiasUteis: 6,
      inicioDiasUteis: 2,
      fimDiasUteis: 8,
      folgaDiasUteis: 4,
    });
    expect(r.disciplinas[3].inicioDiasUteis).toBe(12);
  });

  it("usa dependências explícitas sem esperar toda a coluna quando não é necessário", () => {
    const r = calcularPrazoModeloFluxo([
      disciplina("entrega", 3, 2, ["arquitetura"]),
      disciplina("complementar", 2, 20, ["briefing"]),
      disciplina("arquitetura", 2, 5, ["briefing"]),
      disciplina("briefing", 1, 3),
    ]);

    expect(r.duracaoTotalDiasUteis).toBe(23);
    expect(r.disciplinas[0].inicioDiasUteis).toBe(8);
    expect(r.disciplinas[0].folgaDiasUteis).toBe(13);
    expect(r.caminhoCritico).toEqual(["briefing", "complementar"]);
  });

  it("preserva previsões parciais e não fornece prazo total com dependência sem duração", () => {
    const r = calcularPrazoModeloFluxo([
      disciplina("a", 1, 4),
      disciplina("b", 1),
      disciplina("c", 2, 3),
      disciplina("d", 2, 2, ["a"]),
    ]);

    expect(r.estado).toBe("incompleto");
    expect(r.duracaoTotalDiasUteis).toBeNull();
    expect(r.semDuracao).toEqual(["b"]);
    expect(r.bloqueadas).toEqual(["c"]);
    expect(r.disciplinas[2].inicioDiasUteis).toBeNull();
    expect(r.disciplinas[3].fimDiasUteis).toBe(6);
    expect(r.disciplinas.every((d) => d.folgaDiasUteis === null)).toBe(true);
    expect(r.caminhoCritico).toEqual([]);
  });

  it("mantém a semântica de duração por checklist e tarefas curtas sem duração", () => {
    const modelo = [
      {
        ...disciplina("a", 1, 15),
        checklist_padrao: [{ texto: "Desenho", duracao_dias_uteis: 4 }, { texto: "Confirmar" }],
      },
      disciplina("b", 2, 3),
    ];

    const original = structuredClone(modelo);
    const r = calcularPrazoModeloFluxo(modelo);
    expect(r.duracaoTotalDiasUteis).toBe(7);
    expect(modelo).toEqual(original);
  });

  it.each([0, -1, 1.5, Infinity, NaN])("não transforma duração inválida (%s) em prazo", (dias) => {
    const r = calcularPrazoModeloFluxo([disciplina("a", 1, dias)]);
    expect(r.estado).toBe("incompleto");
    expect(r.duracaoTotalDiasUteis).toBeNull();
    expect(r.semDuracao).toEqual(["a"]);
  });

  it("não mascara um item de checklist inválido com a duração de outro item", () => {
    const modelo = {
      ...disciplina("a", 1, 8),
      checklist_padrao: [
        { texto: "a", duracao_dias_uteis: 2 },
        { texto: "b", duracao_dias_uteis: -1 },
      ],
    };
    const r = calcularPrazoModeloFluxo([modelo]);
    expect(r.estado).toBe("incompleto");
    expect(r.semDuracao).toEqual(["a"]);
  });

  it("indica folga zero nas duas ramificações críticas empatadas", () => {
    const r = calcularPrazoModeloFluxo([disciplina("a", 1, 5), disciplina("b", 1, 5), disciplina("c", 2, 1)]);
    expect(r.duracaoTotalDiasUteis).toBe(6);
    expect(r.disciplinas.map((d) => d.folgaDiasUteis)).toEqual([0, 0, 0]);
    expect(r.caminhoCritico).toEqual(["a", "c"]);
  });

  it("rejeita grafo com ciclo antes de calcular qualquer prazo", () => {
    const r = calcularPrazoModeloFluxo([disciplina("a", 1, 2, ["b"]), disciplina("b", 2, 2)]);
    expect(r.estado).toBe("invalido");
    expect(r.problemas).toEqual([{ tipo: "ciclo", bloqueadas: ["a", "b"] }]);
    expect(r.duracaoTotalDiasUteis).toBeNull();
    expect(r.disciplinas).toEqual([]);
  });

  it("não confunde fluxo vazio com prazo de zero dias", () => {
    const r = calcularPrazoModeloFluxo([]);
    expect(r.estado).toBe("vazio");
    expect(r.duracaoTotalDiasUteis).toBeNull();
  });
});
