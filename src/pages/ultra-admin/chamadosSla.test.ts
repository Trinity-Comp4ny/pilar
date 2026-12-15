import { describe, expect, it } from "vitest";
import { horasUteisEntre, prazoDaPrioridade, resumirSla, situacaoSla, type ChamadoComSla } from "./chamadosSla";

// Brasília é UTC-3: 12:00Z = 09:00 em Brasília.
const br = (dia: number, hora: number, min = 0) => Date.UTC(2026, 11, dia, hora + 3, min);
const iso = (ms: number) => new Date(ms).toISOString();
// 14/12/2026 é segunda-feira.

describe("horasUteisEntre", () => {
  it("dentro do mesmo expediente é o tempo corrido", () => {
    expect(horasUteisEntre(br(14, 9), br(14, 11, 30))).toBe(2.5);
  });

  it("antes da abertura e depois do fechamento não conta", () => {
    expect(horasUteisEntre(br(14, 6), br(14, 9))).toBe(1);
    expect(horasUteisEntre(br(14, 17), br(14, 21))).toBe(1);
  });

  it("atravessa a noite: sexta 17h a segunda 9h = 1h + 1h", () => {
    expect(horasUteisEntre(br(11, 17), br(14, 9))).toBe(2);
  });

  it("fim de semana inteiro vale zero", () => {
    expect(horasUteisEntre(br(12, 8), br(13, 18))).toBe(0);
  });

  it("dia útil cheio são 10 horas", () => {
    expect(horasUteisEntre(br(14, 0), br(15, 0))).toBe(10);
  });

  it("fim antes do início é zero", () => {
    expect(horasUteisEntre(br(14, 12), br(14, 9))).toBe(0);
  });
});

describe("prazoDaPrioridade", () => {
  it("segue a decisão: urgente 1, alta 4, normal 8, baixa 24; desconhecida cai em normal", () => {
    expect([1, 4, 8, 24]).toEqual(["urgente", "alta", "normal", "baixa"].map(prazoDaPrioridade));
    expect(prazoDaPrioridade("outra")).toBe(8);
  });
});

const chamado = (p: Partial<ChamadoComSla> = {}): ChamadoComSla => ({
  createdAt: iso(br(14, 9)),
  atendimento: "novo",
  prioridade: "normal",
  primeiraRespostaEm: null,
  ...p,
});

describe("situacaoSla", () => {
  it("respondido em até o prazo é dentro; depois, fora", () => {
    expect(situacaoSla(chamado({ primeiraRespostaEm: iso(br(14, 16)) }), br(15, 9))).toBe("dentro");
    expect(situacaoSla(chamado({ primeiraRespostaEm: iso(br(15, 10)) }), br(16, 9))).toBe("fora");
  });

  it("sem resposta: corre até o prazo e vence depois", () => {
    expect(situacaoSla(chamado(), br(14, 16))).toBe("correndo");
    expect(situacaoSla(chamado(), br(15, 11))).toBe("vencido");
  });

  it("prioridade urgente vence em 1h útil", () => {
    expect(situacaoSla(chamado({ prioridade: "urgente" }), br(14, 10, 30))).toBe("vencido");
  });

  it("aguardando o cliente sem resposta fica pausado, nunca vencido", () => {
    expect(situacaoSla(chamado({ atendimento: "aguardando_cliente" }), br(20, 9))).toBe("pausado");
  });
});

describe("resumirSla", () => {
  it("calcula percentual dentro do prazo, vencidos e pausados; fechado sem resposta fica fora", () => {
    const agora = br(16, 12);
    const r = resumirSla(
      [
        chamado({ primeiraRespostaEm: iso(br(14, 10)) }),
        chamado({ primeiraRespostaEm: iso(br(15, 15)) }),
        chamado({ createdAt: iso(br(14, 9)) }),
        chamado({ atendimento: "aguardando_cliente" }),
        chamado({ atendimento: "resolvido" }),
      ],
      agora
    );
    expect(r).toEqual({ respondidos: 2, dentro: 1, percentualDentro: 50, vencidos: 1, pausados: 1 });
  });

  it("sem respondidos não há percentual", () => {
    expect(resumirSla([], br(14, 9)).percentualDentro).toBeNull();
  });
});
