import { describe, it, expect } from "vitest";
import {
  buildEventosTarefas,
  buildEventosDisciplinas,
  filtrarVisiveis,
  groupByDia,
  addDays,
  fmtKey,
  todayKey,
  type PrazoEvento,
} from "./eventos";

const hoje = todayKey();
const ontem = fmtKey(addDays(new Date(), -1));
const em3dias = fmtKey(addDays(new Date(), 3));
const em30dias = fmtKey(addDays(new Date(), 30));

describe("buildEventosTarefas", () => {
  it("ignora tarefa sem prazo", () => {
    const eventos = buildEventosTarefas([{ id: "1", titulo: "sem prazo", prazo: null, concluida: false }]);
    expect(eventos).toHaveLength(0);
  });

  it("marca camada tarefa e classifica o estado pela data", () => {
    const eventos = buildEventosTarefas([
      { id: "atrasada", titulo: "a", prazo: ontem, concluida: false },
      { id: "proxima", titulo: "b", prazo: em3dias, concluida: false },
      { id: "futura", titulo: "c", prazo: em30dias, concluida: false },
      { id: "feita", titulo: "d", prazo: ontem, concluida: true },
    ]);
    const porId = Object.fromEntries(eventos.map((e) => [e.id, e]));
    expect(porId.atrasada.camada).toBe("tarefa");
    expect(porId.atrasada.estado).toBe("atrasado");
    expect(porId.proxima.estado).toBe("proximo");
    expect(porId.futura.estado).toBe("futuro");
    // concluída vence a data: mesmo vencida ontem, fica "concluido".
    expect(porId.feita.estado).toBe("concluido");
  });

  it("usa 'Tarefa avulsa' como subtítulo quando não há projeto", () => {
    const [e] = buildEventosTarefas([{ id: "1", titulo: "x", prazo: hoje, concluida: false }]);
    expect(e.subtitulo).toBe("Tarefa avulsa");
  });
});

describe("buildEventosDisciplinas", () => {
  it("carrega o projetoId e ignora disciplina sem prazo", () => {
    const eventos = buildEventosDisciplinas([
      { id: "com", titulo: "Estrutural", prazo: em3dias, concluida: false, projetoId: "p1", projetoNome: "Obra A" },
      { id: "sem", titulo: "Elétrica", prazo: null, concluida: false, projetoId: "p1" },
    ]);
    expect(eventos).toHaveLength(1);
    expect(eventos[0].camada).toBe("disciplina");
    expect(eventos[0].projetoId).toBe("p1");
    expect(eventos[0].subtitulo).toBe("Obra A");
  });
});

describe("filtrarVisiveis", () => {
  const base: PrazoEvento[] = [
    { id: "d", data: hoje, camada: "disciplina", estado: "futuro", titulo: "D", status: "" },
    { id: "t", data: hoje, camada: "tarefa", estado: "futuro", titulo: "T", status: "" },
    { id: "p", data: hoje, camada: "projeto", estado: "futuro", titulo: "P", status: "" },
  ];

  it("esconde só as camadas explicitamente desligadas", () => {
    const visiveis = filtrarVisiveis(base, { disciplina: true, tarefa: true });
    // projeto não está no mapa (undefined) → tratado como visível.
    expect(visiveis.map((e) => e.camada).sort()).toEqual(["disciplina", "projeto", "tarefa"]);
  });

  it("remove a camada projeto no escopo pessoal (desligada)", () => {
    const visiveis = filtrarVisiveis(base, { disciplina: true, tarefa: true, projeto: false });
    expect(visiveis.map((e) => e.camada).sort()).toEqual(["disciplina", "tarefa"]);
  });
});

describe("prazo congelado (spec 141)", () => {
  it("disciplina pausada não vira atraso nem próximo", () => {
    const eventos = buildEventosDisciplinas([
      { id: "pausada", titulo: "Estrutura", prazo: ontem, concluida: false, pausada: true, projetoId: "p1" },
      { id: "ativa", titulo: "Hidráulica", prazo: ontem, concluida: false, projetoId: "p1" },
    ]);
    const porId = Object.fromEntries(eventos.map((e) => [e.id, e]));
    expect(porId.pausada.estado).toBe("pausado");
    expect(porId.ativa.estado).toBe("atrasado");
  });

  it("concluída vence a pausa", () => {
    const [e] = buildEventosDisciplinas([
      { id: "x", titulo: "Fundação", prazo: ontem, concluida: true, pausada: true, projetoId: "p1" },
    ]);
    expect(e.estado).toBe("concluido");
  });
});

describe("tarefa com horário", () => {
  const base = { titulo: "t", prazo: em3dias, concluida: false };

  it("sem hora continua de dia inteiro", () => {
    const [e] = buildEventosTarefas([{ ...base, id: "1" }]);
    expect(e.inicio).toBeUndefined();
    expect(e.fim).toBeUndefined();
  });

  it("usa início e fim no dia do prazo; sem fim, dura uma hora", () => {
    const eventos = buildEventosTarefas([
      { ...base, id: "1", horaInicio: "14:00:00", horaFim: "16:30:00" },
      { ...base, id: "2", horaInicio: "09:00" },
    ]);
    const local = (iso?: string) => new Date(iso!).getHours() * 60 + new Date(iso!).getMinutes();
    expect([local(eventos[0].inicio), local(eventos[0].fim)]).toEqual([840, 990]);
    expect([local(eventos[1].inicio), local(eventos[1].fim)]).toEqual([540, 600]);
  });

  it("no dia, ordena dia inteiro primeiro e depois por hora", () => {
    const porDia = groupByDia(
      buildEventosTarefas([
        { ...base, id: "tarde", horaInicio: "15:00" },
        { ...base, id: "manha", horaInicio: "08:00" },
        { ...base, id: "dia-todo" },
      ])
    );
    expect(porDia.get(em3dias)?.map((e) => e.id)).toEqual(["dia-todo", "manha", "tarde"]);
  });
});
