import { describe, expect, it } from "vitest";
import {
  abertosNoPeriodo,
  contarFila,
  contarReabertos,
  formatarDuracao,
  porCategoria,
  porEmpresa,
  resumirTempos,
  tempoDePrimeiraResposta,
  tempoDeResolucao,
  volumePorPeriodo,
  type ChamadoIndicavel,
} from "./chamadosIndicadores";

const AGORA = new Date(2026, 11, 14, 12).getTime();
const em = (mes: number, dia: number, hora = 9) => new Date(2026, mes - 1, dia, hora).toISOString();

let seq = 0;
const chamado = (p: Partial<ChamadoIndicavel> = {}): ChamadoIndicavel => ({
  id: `c${++seq}`,
  createdAt: em(12, 10),
  atendimento: "novo",
  prioridade: "normal",
  categoria: "bug",
  empresaId: "e1",
  empresaNome: "Escritório Exemplo",
  primeiraRespostaEm: null,
  resolvidoEm: null,
  ...p,
});

describe("contarFila", () => {
  it("conta cada situação e soma em abertos o que não está fechado", () => {
    const fila = contarFila(
      ["novo", "em_atendimento", "aguardando_pilar", "aguardando_cliente", "resolvido", "encerrado"].map(
        (atendimento) => chamado({ atendimento })
      )
    );
    expect(fila).toEqual({
      novos: 1,
      abertos: 4,
      emAtendimento: 1,
      aguardandoPilar: 1,
      aguardandoCliente: 1,
      resolvidos: 1,
      encerrados: 1,
    });
  });
});

describe("abertosNoPeriodo", () => {
  const lista = [chamado({ createdAt: em(12, 13) }), chamado({ createdAt: em(10, 1) })];

  it("corta pela data de abertura", () => {
    expect(abertosNoPeriodo(lista, 30, AGORA)).toHaveLength(1);
  });

  it("sem período devolve tudo", () => {
    expect(abertosNoPeriodo(lista, null, AGORA)).toHaveLength(2);
  });
});

describe("tempos", () => {
  it("devolve nulo sem amostra", () => {
    expect(resumirTempos([])).toEqual({ amostra: 0, media: null, mediana: null });
  });

  it("calcula média e mediana com amostra par e ímpar", () => {
    expect(resumirTempos([10, 1, 4])).toEqual({ amostra: 3, media: 5, mediana: 4 });
    expect(resumirTempos([8, 2, 4, 6]).mediana).toBe(5);
  });

  it("primeira resposta ignora quem não foi respondido", () => {
    const t = tempoDePrimeiraResposta([
      chamado({ createdAt: em(12, 10, 9), primeiraRespostaEm: em(12, 10, 11) }),
      chamado(),
    ]);
    expect(t).toEqual({ amostra: 1, media: 2, mediana: 2 });
  });

  it("resolução deixa de fora fechado sem resposta e não conta chamado reaberto", () => {
    const t = tempoDeResolucao([
      chamado({
        atendimento: "resolvido",
        createdAt: em(12, 10, 9),
        primeiraRespostaEm: em(12, 10, 10),
        resolvidoEm: em(12, 11, 9),
      }),
      // histórico: resolvido_em é a data da migration
      chamado({ atendimento: "encerrado", createdAt: em(3, 1), resolvidoEm: em(12, 1) }),
      chamado({ atendimento: "aguardando_pilar", primeiraRespostaEm: em(12, 10, 10) }),
    ]);
    expect(t).toEqual({ amostra: 1, media: 24, mediana: 24, foraDaConta: 1 });
  });

  it("formata minutos, horas e dias", () => {
    expect(formatarDuracao(null)).toBe("Sem dado");
    expect(formatarDuracao(0.5)).toBe("30 min");
    expect(formatarDuracao(3)).toBe("3 h");
    expect(formatarDuracao(3.25)).toBe("3 h 15 min");
    expect(formatarDuracao(60)).toBe("2,5 dias");
  });
});

describe("agrupamentos", () => {
  const lista = [
    chamado(),
    chamado({ atendimento: "resolvido" }),
    chamado({ categoria: "duvida", empresaId: null, empresaNome: null }),
  ];

  it("por categoria, do maior para o menor, com o que segue aberto", () => {
    expect(porCategoria(lista, (c) => c.toUpperCase())).toEqual([
      { chave: "bug", rotulo: "BUG", total: 2, abertos: 1 },
      { chave: "duvida", rotulo: "DUVIDA", total: 1, abertos: 1 },
    ]);
  });

  it("por empresa, juntando quem não tem", () => {
    expect(porEmpresa(lista).map((g) => [g.rotulo, g.total])).toEqual([
      ["Escritório Exemplo", 2],
      ["Sem empresa", 1],
    ]);
  });
});

describe("volumePorPeriodo", () => {
  it("agrupa por semana começando na segunda e mantém semanas vazias", () => {
    const { granularidade, faixas } = volumePorPeriodo(
      [chamado({ createdAt: em(12, 13) }), chamado({ createdAt: em(12, 7) }), chamado({ createdAt: em(11, 20) })],
      30,
      AGORA
    );
    expect(granularidade).toBe("semana");
    expect(faixas.map((f) => f.total)).toEqual([0, 1, 0, 0, 2, 0]);
    expect(new Date(faixas[0].inicio).getDay()).toBe(1);
  });

  it("sem período agrupa por mês desde o primeiro chamado", () => {
    const { granularidade, faixas } = volumePorPeriodo(
      [chamado({ createdAt: em(10, 5) }), chamado({ createdAt: em(12, 1) })],
      null,
      AGORA
    );
    expect(granularidade).toBe("mes");
    expect(faixas.map((f) => f.total)).toEqual([1, 0, 1]);
  });

  it("limita o número de faixas", () => {
    expect(volumePorPeriodo([chamado({ createdAt: em(1, 5) })], null, AGORA, 6).faixas).toHaveLength(6);
  });

  it("sem chamado não desenha faixa", () => {
    expect(volumePorPeriodo([], 30, AGORA).faixas).toEqual([]);
  });
});

describe("contarReabertos", () => {
  it("conta chamados distintos e o total de reaberturas, só dos chamados do recorte", () => {
    const lista = [chamado({ id: "a" }), chamado({ id: "b" }), chamado({ id: "c" })];
    const r = contarReabertos(lista, [
      { chamadoId: "a" },
      { chamadoId: "a" },
      { chamadoId: "b" },
      { chamadoId: "fora-do-recorte" },
    ]);
    expect(r).toEqual({ chamados: 2, reaberturas: 3 });
  });

  it("sem reabertura registrada é zero", () => {
    expect(contarReabertos([chamado()], [])).toEqual({ chamados: 0, reaberturas: 0 });
  });
});
