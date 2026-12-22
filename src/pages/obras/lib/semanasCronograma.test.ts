import { describe, expect, it } from "vitest";
import { montarArvoreCronograma } from "./obraArvore";
import { semanasDoCronograma } from "./semanasCronograma";

const hoje = new Date("2026-12-22T12:00:00"); // terça; a semana começa em 21/12
const no = (id: string, nivel: string, parent_id: string | null, fim: string | null = null) => ({
  id,
  nivel,
  parent_id,
  nome: id,
  ordem: 1,
  data_inicio: fim && "2026-12-01",
  data_fim: fim,
  created_at: "2026-01-01",
});
const tarefa = (id: string, prazo: string | null, status = "pendente", obra_frente_id: string | null = "Piso") => ({
  id,
  titulo: id,
  prazo,
  status,
  obra_frente_id,
  data_inicio: null,
  created_at: "2026-01-01",
});

describe("semanasDoCronograma", () => {
  it("agrupa pelo fim: atrasado primeiro, depois as semanas em ordem", () => {
    const { fases, soltas } = montarArvoreCronograma(
      [
        no("Acabamento", "fase", null, "2027-01-20"),
        no("Banho", "etapa", "Acabamento"),
        no("Piso", "servico", "Banho"),
        no("Louça", "servico", "Banho", "2026-12-30"),
        no("Vidro", "servico", "Banho"),
      ],
      [
        tarefa("Assentar", "2026-12-23"),
        tarefa("Regularizar", "2026-12-21", "concluida"),
        tarefa("Cobrar box", "2026-12-18"),
        tarefa("Demolir", "2026-12-02", "concluida"),
        tarefa("Rejuntar", null),
        tarefa("Avulsa", "2026-12-24", "pendente", null),
      ],
      hoje
    );
    const r = semanasDoCronograma(fases, soltas, hoje);
    expect(r.grupos.map((g) => [g.titulo, g.itens.map((i) => i.titulo)])).toEqual([
      ["Atrasado", ["Cobrar box"]],
      ["Esta semana", ["Regularizar", "Assentar", "Avulsa"]],
      ["Próxima semana", ["Louça"]],
      ["18/01 a 24/01", ["Fim de Acabamento"]],
    ]);
    expect(r.grupos[1].itens[1]).toMatchObject({ local: "Acabamento › Banho › Piso", marco: false, atrasado: false });
    expect(r.grupos[3].itens[0]).toMatchObject({ marco: true, concluido: false });
    expect(r).toMatchObject({ anteriores: 1, semData: 2 });
  });

  it("fase sem data não aparece nem conta como sem data", () => {
    const { fases, soltas } = montarArvoreCronograma([no("Estrutura", "fase", null)], [], hoje);
    expect(semanasDoCronograma(fases, soltas, hoje)).toEqual({ grupos: [], anteriores: 0, semData: 0 });
  });
});
