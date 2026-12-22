import { describe, expect, it } from "vitest";
import type { RdoRow } from "@/pages/obras/hooks/useObraRdo";
import { montarRelatorioSemanal } from "./relatorioSemanal";

const hoje = new Date("2026-12-22T15:00:00Z");
const rdo = (data: string, atividades: string | null, resto: Partial<RdoRow> = {}) =>
  ({ id: data, data, atividades, ...resto }) as RdoRow;
const tarefa = (titulo: string, data_inicio: string | null, status = "pendente") => ({
  titulo,
  data_inicio,
  status,
  prazo: null,
});

describe("montarRelatorioSemanal", () => {
  it("usa o diário dos sete dias, o que começa nos próximos sete e o avanço", () => {
    const r = montarRelatorioSemanal(
      [
        rdo("2026-12-21", " Laje concretada ", { ocorrencias: "Atraso do caminhão", pendencias: "Cobrar fornecedor" }),
        rdo("2026-12-16", "Alvenaria"),
        rdo("2026-12-15", "Fora do período"),
        rdo("2026-12-18", null),
      ],
      [
        tarefa("Conduítes", "2026-12-28"),
        tarefa("Reboco", "2026-12-24"),
        tarefa("Pintura", "2027-01-20"),
        tarefa("Fundação", "2026-12-23", "concluida"),
      ],
      hoje
    );
    expect(r.texto).toBe(
      "Semana de 16/12 a 22/12\n\nO que foi feito\n16/12: Alvenaria\n21/12: Laje concretada\n\n" +
        "Próximos 7 dias\nReboco, a partir de 24/12\nConduítes, a partir de 28/12\n\nAndamento: 25% das tarefas concluídas."
    );
    expect(r).toMatchObject({ dias: 3, avanco: 25 });
    expect(r.texto).not.toMatch(/Atraso|Cobrar/);
  });

  it("obra sem registro nem tarefa não inventa nada", () => {
    expect(montarRelatorioSemanal([], [], hoje)).toEqual({
      texto: "Semana de 16/12 a 22/12",
      dias: 0,
      avanco: null,
    });
  });
});
