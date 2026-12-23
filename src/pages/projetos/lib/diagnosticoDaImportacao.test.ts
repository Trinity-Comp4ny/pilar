import { describe, expect, it } from "vitest";
import { diagnosticar } from "./diagnosticoDaImportacao";
import type { ProjetoLido } from "./importarProjetos";

const projeto = (id: string, p: Partial<ProjetoLido>): ProjetoLido => ({
  id,
  nome: `Projeto ${id}`,
  cliente: null,
  local: null,
  area: null,
  valor: null,
  inicio: null,
  previsao: null,
  conclusao: null,
  status: "Em andamento",
  disciplinas: [],
  repetido: false,
  avisos: [],
  ...p,
});

describe("diagnosticar", () => {
  it("separa o que está atrasado, sem prazo e entregue depois", () => {
    const d = diagnosticar(
      [
        projeto("a", { previsao: "2026-12-20", valor: 1000 }),
        projeto("b", { previsao: "2026-12-01", valor: 500, status: "Revisão" }),
        projeto("c", { previsao: "2026-12-23" }),
        projeto("d", { status: "Planejamento", valor: 9000 }),
        projeto("e", { status: "Concluído", previsao: "2026-11-10", conclusao: "2026-11-20" }),
        projeto("f", { status: "Concluído", previsao: "2026-11-10", conclusao: "2026-11-10" }),
        projeto("g", { status: "Concluído", previsao: "2026-11-10" }),
        projeto("h", { status: "Cancelado", previsao: "2026-01-01" }),
      ],
      "2026-12-23"
    );
    expect(d).toEqual({
      emAndamento: 3,
      valorEmAndamento: 1500,
      atrasados: [
        { id: "b", nome: "Projeto b", dias: 22 },
        { id: "a", nome: "Projeto a", dias: 3 },
      ],
      semPrazo: 1,
      entregues: 2,
      entreguesDepois: 1,
      atrasoMedio: 10,
    });
  });

  it("tudo em dia não inventa atraso nem valor", () => {
    expect(diagnosticar([projeto("a", { previsao: "2027-01-10" })], "2026-12-23")).toMatchObject({
      valorEmAndamento: null,
      atrasados: [],
      atrasoMedio: null,
    });
  });

  it("sem nenhum prazo na planilha não há diagnóstico", () => {
    expect(diagnosticar([projeto("a", {}), projeto("b", { status: "Concluído" })], "2026-12-23")).toBeNull();
    expect(diagnosticar([], "2026-12-23")).toBeNull();
  });
});
