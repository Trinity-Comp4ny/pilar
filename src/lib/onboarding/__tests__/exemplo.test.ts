import { describe, expect, it } from "vitest";
import { formatDateLocal, isBusinessDay, parseDateLocal } from "@/lib/businessDays";
import { montarExemplo } from "@/lib/onboarding/exemplo";
import { TAREFAS_DA_ENTREGA, TIPOS_OBRA } from "@/lib/onboarding/fluxosProntos";
import { TIPOS_NEGOCIO, entregasDoTipo, fluxoDoExemplo, montarFluxosDeObra } from "@/lib/onboarding/personalizacao";
import { normalizarEstrutura } from "@/pages/obras/lib/fluxoObra";

const HOJE = "2026-12-22";

describe("fluxos prontos", () => {
  it("toda entrega oferecida tem tarefas com duração", () => {
    for (const tipo of TIPOS_NEGOCIO)
      for (const e of entregasDoTipo(tipo.value)) {
        const tarefas = TAREFAS_DA_ENTREGA[e.value] ?? [];
        expect(tarefas.length, e.value).toBeGreaterThan(0);
        for (const t of tarefas) expect(t.duracao_dias_uteis, t.texto).toBeGreaterThan(0);
      }
  });

  it("os cronogramas de obra são lidos pelo app como foram escritos", () => {
    for (const o of TIPOS_OBRA) expect(normalizarEstrutura(o.estrutura)).toEqual(o.estrutura);
  });

  it("só quem executa obra ganha cronograma, um por tipo escolhido", () => {
    expect(montarFluxosDeObra("obra", ["reforma", "construcao"]).map((f) => f.nome)).toEqual([
      "Construção do zero",
      "Reforma",
    ]);
    expect(montarFluxosDeObra("obra", ["reforma"])[0].dias).toBeGreaterThan(0);
    expect(montarFluxosDeObra("sob_medida", ["reforma"])).toEqual([]);
  });
});

describe("projeto de exemplo", () => {
  const exemploDe = (tipo: "projeto" | "sob_medida", entregas: string[], hoje = HOJE) =>
    montarExemplo(fluxoDoExemplo(tipo, entregas)?.disciplinas ?? [], hoje);

  it("primeira etapa pronta, a seguinte no começo, com tarefas marcadas", () => {
    const e = exemploDe("projeto", ["arquitetura", "estrutural"]);
    expect(e?.disciplinas.map((d) => d.status)).toEqual(["Concluído", "Em Andamento"]);
    expect(e?.disciplinas[0].data_fim_real).toBe(e?.disciplinas[0].data_fim);
    expect(e?.disciplinas[1].tarefas.map((t) => t.concluido)).toEqual([true, false, false, false]);
  });

  it("sem resposta usa um conjunto comum, e o sob medida usa as etapas dele", () => {
    expect(exemploDe("projeto", [])?.disciplinas).toHaveLength(3);
    expect(exemploDe("sob_medida", [])?.disciplinas.map((d) => d.status)).toEqual([
      "Concluído",
      "Em Andamento",
      "Não Iniciado",
      "Não Iniciado",
    ]);
  });

  it("nunca nasce atrasado nem começa fora de dia útil, em qualquer dia do ano e qualquer combinação", () => {
    const combinacoes = [[], ["geotecnia"], ["arquitetura", "geotecnia"], ["estrutural", "instalacoes", "civil_infra"]];
    for (let i = 0; i < 366; i += 1) {
      const dia = parseDateLocal("2026-01-01");
      dia.setDate(dia.getDate() + i);
      const hoje = formatDateLocal(dia);
      for (const e of [...combinacoes.map((c) => exemploDe("projeto", c, hoje)), exemploDe("sob_medida", [], hoje)]) {
        if (!e) throw new Error("sem exemplo");
        expect(isBusinessDay(parseDateLocal(e.data_inicio)), hoje).toBe(true);
        expect(e.data_inicio <= hoje).toBe(true);
        expect(e.data_previsao > hoje, hoje).toBe(true);
        for (const d of e.disciplinas) {
          if (d.status === "Concluído") expect(d.data_fim <= hoje, hoje).toBe(true);
          else expect(d.data_fim > hoje, `${hoje} ${d.nome}`).toBe(true);
          if (d.status === "Não Iniciado") expect(d.data_inicio > hoje, `${hoje} ${d.nome}`).toBe(true);
        }
        expect(e.disciplinas.some((d) => d.status === "Em Andamento")).toBe(true);
      }
    }
  });

  it("sem disciplina não há exemplo", () => {
    expect(montarExemplo([], HOJE)).toBeNull();
    expect(fluxoDoExemplo("obra", [])).toBeNull();
  });
});
