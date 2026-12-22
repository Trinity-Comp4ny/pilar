import { describe, expect, it } from "vitest";
import type { ObraCronograma } from "@/pages/projetos/hooks/useObrasCronograma";
import {
  SEM_FILTRO_OBRAS,
  buildEventosObras,
  fasesDaObra,
  filtrarObras,
  obraAtrasada,
  periodoDaObra,
} from "./obrasNoCronograma";

const obra = (extra: Partial<ObraCronograma> = {}): ObraCronograma => ({
  id: "o1",
  nome: "Obra Horizonte",
  status: "em_andamento",
  cliente_id: "c1",
  responsavel_id: "p1",
  data_inicio_prevista: "2026-09-01",
  data_fim_prevista: "2026-12-10",
  data_inicio_real: null,
  data_fim_real: null,
  responsavel: { id: "p1", nome: "Thiago" },
  obra_frente: [],
  ...extra,
});
const fase = (nome: string, ordem: number, ini: string | null, fim: string | null, nivel = "fase") => ({
  id: nome,
  nome,
  ordem,
  nivel,
  data_inicio: ini,
  data_fim: fim,
});
const HOJE = new Date(2026, 11, 22);

describe("obras no cronograma geral", () => {
  it("filtra por busca, cliente e pessoa, e some com filtro que só existe em projeto", () => {
    const lista = [obra(), obra({ id: "o2", nome: "Casa Jardins", cliente_id: null, responsavel_id: null })];
    expect(filtrarObras(lista, SEM_FILTRO_OBRAS)).toHaveLength(2);
    expect(filtrarObras(lista, { ...SEM_FILTRO_OBRAS, busca: " casa " }).map((o) => o.id)).toEqual(["o2"]);
    expect(filtrarObras(lista, { ...SEM_FILTRO_OBRAS, clienteIds: ["c1"] }).map((o) => o.id)).toEqual(["o1"]);
    expect(filtrarObras(lista, { ...SEM_FILTRO_OBRAS, pessoaIds: ["p1"] }).map((o) => o.id)).toEqual(["o1"]);
    expect(filtrarObras(lista, { ...SEM_FILTRO_OBRAS, soProjeto: true })).toEqual([]);
  });

  it("usa a data real, depois a prevista, depois a das fases", () => {
    expect(periodoDaObra(obra({ data_inicio_real: "2026-09-10" }))!.inicio.getDate()).toBe(10);
    const semDatas = { data_inicio_prevista: null, data_fim_prevista: null };
    const p = periodoDaObra(
      obra({
        ...semDatas,
        obra_frente: [fase("B", 2, "2026-10-01", "2026-11-30"), fase("A", 1, "2026-09-05", "2026-09-30")],
      })
    )!;
    expect([p.inicio.getMonth(), p.fim.getMonth()]).toEqual([8, 10]);
    expect(periodoDaObra(obra(semDatas))).toBeNull();
    expect(periodoDaObra(obra({ data_fim_prevista: "2026-01-01" }))).toBeNull();
  });

  it("lista só as fases, em ordem", () => {
    const o = obra({
      obra_frente: [fase("B", 2, null, null), fase("x", 1, null, null, "etapa"), fase("A", 1, null, null)],
    });
    expect(fasesDaObra(o).map((f) => f.nome)).toEqual(["A", "B"]);
  });

  it("atraso não vale para obra concluída, paralisada ou já entregue", () => {
    expect(obraAtrasada(obra(), HOJE)).toBe(true);
    expect(obraAtrasada(obra({ status: "paralisada" }), HOJE)).toBe(false);
    expect(obraAtrasada(obra({ data_fim_real: "2026-12-15" }), HOJE)).toBe(false);
    expect(obraAtrasada(obra({ data_fim_prevista: "2027-03-01" }), HOJE)).toBe(false);
  });

  it("vira evento no fim da obra, com o estado certo", () => {
    const estado = (extra: Partial<ObraCronograma>) => buildEventosObras([obra(extra)], HOJE)[0]?.estado;
    expect(estado({})).toBe("atrasado");
    expect(estado({ status: "concluida" })).toBe("concluido");
    expect(estado({ status: "paralisada" })).toBe("pausado");
    expect(estado({ data_fim_prevista: "2026-12-28" })).toBe("proximo");
    expect(estado({ data_fim_prevista: "2027-03-01" })).toBe("futuro");
    expect(buildEventosObras([obra({ data_inicio_prevista: null })], HOJE)).toEqual([]);
  });
});
