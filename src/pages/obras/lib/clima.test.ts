import { afterEach, describe, expect, it, vi } from "vitest";
import {
  alertasClimaTarefas,
  buscarClimaDoDia,
  buscarPrevisao,
  climaDoDiaEmSerie,
  climaPorCodigo,
  corTemperatura,
  diasComChuva,
  direcaoVento,
  nivelUV,
  type DiaPrevisao,
  type TarefaSensivel,
} from "./clima";

describe("climaPorCodigo (WMO)", () => {
  it("céu limpo é sol, sem chuva", () => {
    const r = climaPorCodigo(0);
    expect(r.categoria).toBe("sol");
    expect(r.chuva).toBe(false);
    expect(r.rdo).toBe("ensolarado");
  });

  it("chuva forte (65) marca chuva e mapeia para chuva_forte do RDO", () => {
    const r = climaPorCodigo(65);
    expect(r.chuva).toBe(true);
    expect(r.rdo).toBe("chuva_forte");
  });

  it("trovoada (95) é tempestade e chuva forte", () => {
    const r = climaPorCodigo(95);
    expect(r.categoria).toBe("tempestade");
    expect(r.rdo).toBe("chuva_forte");
  });

  it("código nulo/desconhecido não quebra", () => {
    expect(climaPorCodigo(null).label).toBe("Indisponível");
    expect(climaPorCodigo(9999).chuva).toBe(false);
  });
});

describe("climaDoDiaEmSerie (spec 080)", () => {
  const serie = { time: ["2026-08-30", "2026-08-31", "2026-09-01"], weather_code: [0, 63, 3] };

  it("acha o código da data exata e mapeia pro enum do RDO", () => {
    expect(climaDoDiaEmSerie(serie, "2026-08-31")).toBe("chuvoso");
    expect(climaDoDiaEmSerie(serie, "2026-09-01")).toBe("nublado");
  });

  it("data fora da série devolve null (formulário não sugere nada)", () => {
    expect(climaDoDiaEmSerie(serie, "2026-01-01")).toBeNull();
  });

  it("série ausente devolve null", () => {
    expect(climaDoDiaEmSerie(undefined, "2026-09-01")).toBeNull();
  });
});

describe("buscarClimaDoDia (spec 080)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("aceita a resposta REAL do Open-Meteo pra daily=weather_code (só time+weather_code, sem os campos de buscarPrevisao)", async () => {
    // Regressão: buscarClimaDoDia pedia só `weather_code` na API, mas validava
    // contra o schema de buscarPrevisao (exige temperatura/vento/UV/sunrise...).
    // O parse sempre falhava e devolvia null silenciosamente — nunca sugeria nada.
    const respostaReal = {
      latitude: -22.249561,
      longitude: -49.927673,
      daily: { time: ["2026-09-01"], weather_code: [80] },
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => respostaReal }));
    const resultado = await buscarClimaDoDia(-22.21389, -49.94583, "2026-09-01");
    expect(resultado).toBe("chuvoso");
  });

  it("devolve null quando o fetch falha, sem lançar", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) }));
    const resultado = await buscarClimaDoDia(-22.21389, -49.94583, "2026-09-01");
    expect(resultado).toBeNull();
  });
});

describe("buscarPrevisao", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("aceita null na cauda dos 16 dias e descarta o dia/hora sem dados", async () => {
    // Regressão PILAR-38/39: o Open-Meteo devolve null em código e temperatura
    // fora do horizonte do modelo; o schema exigia número e a tela inteira caía.
    const resposta = {
      current: { temperature_2m: 25.8, weather_code: 3, is_day: 1 },
      hourly: {
        time: ["2099-01-01T00:00", "2099-01-01T01:00"],
        temperature_2m: [20, null],
        weather_code: [1, null],
        precipitation_probability: [10, null],
        precipitation: [0, null],
        is_day: [0, null],
      },
      daily: {
        time: ["2099-01-01", "2099-01-02"],
        weather_code: [3, null],
        temperature_2m_max: [30, null],
        temperature_2m_min: [18, null],
        precipitation_probability_max: [20, null],
        precipitation_sum: [0, null],
        wind_speed_10m_max: [12, null],
        uv_index_max: [8, null],
        sunrise: ["2099-01-01T05:30", "2099-01-02T05:30"],
        sunset: ["2099-01-01T18:30", "2099-01-02T18:30"],
      },
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => resposta }));
    const previsao = await buscarPrevisao(-22.2, -49.9);
    expect(previsao.dias).toHaveLength(1);
    expect(previsao.dias[0]).toMatchObject({ data: "2099-01-01", code: 3, tempMax: 30 });
    expect(previsao.horas).toHaveLength(1);
    expect(previsao.atual.temp).toBe(26);
  });
});

describe("diasComChuva", () => {
  const dia = (over: Partial<DiaPrevisao>): DiaPrevisao => ({
    data: "2026-08-01",
    code: 0,
    tempMax: 25,
    tempMin: 15,
    chuvaProb: 0,
    chuvaMm: 0,
    ventoMax: 10,
    uvMax: 5,
    nascer: null,
    ocaso: null,
    ...over,
  });

  it("pega dia por probabilidade alta mesmo com código de sol", () => {
    expect(diasComChuva([dia({ chuvaProb: 70 })])).toHaveLength(1);
  });

  it("pega dia por código de chuva mesmo com probabilidade baixa", () => {
    expect(diasComChuva([dia({ code: 61, chuvaProb: 10 })])).toHaveLength(1);
  });

  it("com os quatro modelos, vale o acordo e não a previsão única", () => {
    const acordo = (modelos: number) => ({ data: "2026-08-01", modelos, total: 4, mm: 9 });
    const dias = [dia({ chuvaProb: 95, code: 63, acordo: acordo(1) }), dia({ acordo: acordo(2) })];
    expect(diasComChuva(dias)).toEqual([dias[1]]);
  });

  it("ignora dia seco", () => {
    expect(diasComChuva([dia({ code: 1, chuvaProb: 20 })])).toHaveLength(0);
  });
});

describe("direcaoVento", () => {
  it("mapeia graus para rosa dos ventos", () => {
    expect(direcaoVento(0)).toBe("N");
    expect(direcaoVento(90)).toBe("L");
    expect(direcaoVento(180)).toBe("S");
    expect(direcaoVento(270)).toBe("O");
  });
  it("vazio para nulo", () => {
    expect(direcaoVento(null)).toBe("");
  });
});

describe("corTemperatura", () => {
  const hue = (s: string) => Number(/hsl\((\d+)/.exec(s)?.[1] ?? "-1");
  it("frio tende ao azul (matiz alto) e quente ao vermelho (matiz baixo)", () => {
    expect(hue(corTemperatura(0))).toBeGreaterThan(hue(corTemperatura(35)));
  });
  it("satura nos extremos sem estourar", () => {
    expect(hue(corTemperatura(-20))).toBeLessThanOrEqual(240);
    expect(hue(corTemperatura(60))).toBeGreaterThanOrEqual(0);
  });
  it("mostra variação real na faixa BR (frio ≠ ameno ≠ quente)", () => {
    const frio = hue(corTemperatura(10));
    const ameno = hue(corTemperatura(22));
    const quente = hue(corTemperatura(30));
    expect(frio).toBeGreaterThan(ameno);
    expect(ameno).toBeGreaterThan(quente);
  });
});

describe("nivelUV", () => {
  it("classifica pela escala OMS", () => {
    expect(nivelUV(1)).toBe("Baixo");
    expect(nivelUV(5)).toBe("Moderado");
    expect(nivelUV(7)).toBe("Alto");
    expect(nivelUV(9)).toBe("Muito alto");
    expect(nivelUV(12)).toBe("Extremo");
  });
});

describe("alertasClimaTarefas", () => {
  const dia = (over: Partial<DiaPrevisao>): DiaPrevisao => ({
    data: "2026-08-01",
    code: 0,
    tempMax: 25,
    tempMin: 15,
    chuvaProb: 0,
    chuvaMm: 0,
    ventoMax: 10,
    uvMax: 5,
    nascer: null,
    ocaso: null,
    ...over,
  });
  const tarefa = (over: Partial<TarefaSensivel>): TarefaSensivel => ({
    id: "t1",
    titulo: "Concretar laje",
    sensivel_clima: "concretagem",
    data_inicio: "2026-08-01",
    prazo: "2026-08-03",
    status: "em_andamento",
    ...over,
  });

  const chuva = (data: string, modelos: number, mm = 18) => dia({ data, acordo: { data, modelos, total: 4, mm } });

  it("três modelos: chuva provável, com o acordo e o volume no texto", () => {
    expect(alertasClimaTarefas([tarefa({})], [chuva("2026-08-02", 3)])).toEqual([
      {
        tarefaId: "t1",
        titulo: "Concretar laje",
        tipo: "concretagem",
        data: "2026-08-02",
        motivo: "chuva",
        nivel: "provavel",
        detalhe: "3 de 4 previsões indicam chuva, cerca de 18 mm",
      },
    ]);
  });

  it("dois modelos pedem acompanhar; um só não avisa", () => {
    expect(alertasClimaTarefas([tarefa({})], [chuva("2026-08-02", 2)])[0].nivel).toBe("possivel");
    expect(alertasClimaTarefas([tarefa({})], [chuva("2026-08-02", 1)])).toEqual([]);
  });

  it("o dia provável passa na frente do possível, mesmo depois dele", () => {
    const [a] = alertasClimaTarefas(
      [tarefa({})],
      [chuva("2026-08-01", 2), chuva("2026-08-02", 4), chuva("2026-08-03", 3)]
    );
    expect(a.data).toBe("2026-08-02");
  });

  it("olha só os próximos sete dias", () => {
    const dias = Array.from({ length: 8 }, (_, i) => chuva(`2026-08-0${i + 1}`, i === 7 ? 4 : 0));
    expect(alertasClimaTarefas([tarefa({ prazo: "2026-08-20" })], dias)).toEqual([]);
  });

  it("içamento alerta por vento forte, não por chuva", () => {
    const t = tarefa({ id: "t2", titulo: "Içar viga", sensivel_clima: "icamento" });
    const semAlerta = alertasClimaTarefas([t], [{ ...chuva("2026-08-01", 4), ventoMax: 20 }]);
    expect(semAlerta).toHaveLength(0);
    const comAlerta = alertasClimaTarefas([t], [dia({ ventoMax: 55 })]);
    expect(comAlerta[0].motivo).toBe("vento");
  });

  it("ignora tarefa concluída, sem tipo ou sem janela", () => {
    const dias = [chuva("2026-08-01", 4)];
    expect(alertasClimaTarefas([tarefa({ status: "concluida" })], dias)).toHaveLength(0);
    expect(alertasClimaTarefas([tarefa({ sensivel_clima: null })], dias)).toHaveLength(0);
    expect(alertasClimaTarefas([tarefa({ prazo: null })], dias)).toHaveLength(0);
  });

  it("não alerta quando o dia de chuva está fora da janela da tarefa", () => {
    const r = alertasClimaTarefas([tarefa({})], [chuva("2026-08-10", 4)]);
    expect(r).toHaveLength(0);
  });

  it("probabilidade alta de um modelo só não avisa", () => {
    expect(alertasClimaTarefas([tarefa({})], [dia({ data: "2026-08-02", code: 61, chuvaProb: 95 })])).toEqual([]);
  });
});
