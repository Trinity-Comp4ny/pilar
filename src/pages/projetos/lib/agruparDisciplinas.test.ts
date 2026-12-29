import { describe, expect, it } from "vitest";
import type { Evidencia } from "@/hooks/useConfirmacoes";
import type { DisciplinaResponsavel, Projeto } from "@/types/projetos";
import { agruparDisciplinas, noRecorte, type LinhaDisciplina } from "./agruparDisciplinas";

const dia = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("en-CA");
};
const d = (disciplina: string, extra: Partial<DisciplinaResponsavel> = {}) =>
  ({
    id: disciplina,
    disciplina,
    responsavel_id: "",
    responsavel_nome: "",
    status: "Em andamento",
    ...extra,
  }) as DisciplinaResponsavel;
const l = (disc: DisciplinaResponsavel, projeto = "Clínica"): LinhaDisciplina => ({
  projeto: { id: projeto, nome: projeto } as Projeto,
  disciplina: disc,
});

describe("agruparDisciplinas", () => {
  it("por prazo, vai da atrasada à concluída", () => {
    const grupos = agruparDisciplinas(
      [
        l(d("Feita", { status: "Concluído" })),
        l(d("Sem data")),
        l(d("Longe", { data_previsao: dia(60) })),
        l(d("Mês", { data_previsao: dia(20) })),
        l(d("Semana", { data_previsao: dia(3) })),
        l(d("Tarde", { data_previsao: dia(-5) })),
      ],
      "prazo"
    );
    expect(grupos.map((g) => g.titulo)).toEqual([
      "Atrasadas",
      "Próximos 7 dias",
      "Próximos 30 dias",
      "Depois",
      "Sem prazo",
      "Concluídas",
    ]);
    expect(grupos[0].atrasadas).toBe(0);
  });

  it("por projeto, ordena por prazo e conta as atrasadas", () => {
    const [g] = agruparDisciplinas(
      [
        l(d("Pronta", { status: "Concluído", data_previsao: dia(-9) })),
        l(d("Zeta")),
        l(d("Alfa")),
        l(d("Hidráulica", { data_previsao: dia(-2) })),
      ],
      "projeto"
    );
    expect(g.linhas.map((x) => x.disciplina.disciplina)).toEqual(["Hidráulica", "Alfa", "Zeta", "Pronta"]);
    expect(g.atrasadas).toBe(1);
    expect(g.concluidas).toBe(1);
  });

  it("por responsável, repete a dividida e deixa a sem dono por último", () => {
    const dividida = d("Elétrica", {
      responsaveis: [
        { responsavel_id: "1", responsavel_nome: "Bruno" },
        { responsavel_id: "2", responsavel_nome: "Ana" },
      ],
    } as Partial<DisciplinaResponsavel>);
    const grupos = agruparDisciplinas([l(d("Solta")), l(dividida)], "responsavel");
    expect(grupos.map((g) => g.titulo)).toEqual(["Ana", "Bruno", "Sem responsável"]);
  });

  it("por disciplina, junta os projetos do mesmo nome", () => {
    const grupos = agruparDisciplinas([l(d("Elétrica")), l(d("Elétrica")), l(d("Alvenaria"))], "disciplina");
    expect(grupos.map((g) => [g.titulo, g.linhas.length])).toEqual([
      ["Alvenaria", 1],
      ["Elétrica", 2],
    ]);
  });

  it("recortes só valem para disciplina aberta", () => {
    const e = { arquivo_sem_resposta: true, sem_confirmacao: false } as unknown as Evidencia;
    expect(noRecorte(d("a"), "todas", undefined)).toBe(true);
    expect(noRecorte(d("a", { status: "Concluído" }), "arquivo_novo", e)).toBe(false);
    expect(noRecorte(d("a", { data_previsao: dia(-1) }), "atrasadas", undefined)).toBe(true);
    expect(noRecorte(d("a"), "arquivo_novo", e)).toBe(true);
    expect(noRecorte(d("a"), "sem_confirmacao", e)).toBe(false);
    expect(noRecorte(d("a"), "sem_confirmacao", undefined)).toBe(false);
  });
});
