import { describe, expect, it } from "vitest";
import { montarEventoPrimario, type EntradaEventoPrimario, type EventoPrimario } from "./eventosPrimarios";

function entrada(ajustes: Partial<EntradaEventoPrimario> = {}): EntradaEventoPrimario {
  return {
    empresaId: "emp-1",
    tipo: "aditivo_recebido",
    entidadeId: "aditivo-1",
    ocorrenciaId: "pagamento-1",
    origemVersao: 1,
    atorId: "user-1",
    ocorridoEm: "2026-11-30T12:00:00.000Z",
    registradoEm: "2026-11-30T12:00:01.000Z",
    evidencias: [{ tipo: "movimentacao_financeira", id: "pagamento-1" }],
    valorCentavos: 50000,
    metodologiaVersao: 1,
    ...ajustes,
  };
}

function evento(ajustes: Partial<EntradaEventoPrimario> = {}): EventoPrimario {
  const resultado = montarEventoPrimario(entrada(ajustes));
  if (!resultado.ok) throw new Error(resultado.problemas.join(", "));
  return resultado.evento;
}

describe("eventos primarios da Pilar", () => {
  it("a mesma ocorrencia conserva a chave no retry, mesmo em outro instante de registro", () => {
    expect(evento({ registradoEm: "2026-11-30T12:10:00.000Z" }).chave).toBe(evento().chave);
  });

  it("nao confunde empresas nem pagamentos distintos", () => {
    expect(evento({ empresaId: "emp-2" }).chave).not.toBe(evento().chave);
    expect(evento({ ocorrenciaId: "pagamento-2" }).chave).not.toBe(evento().chave);
  });

  it("separa receita adicional, recuperacao, desembolso postergado e economia", () => {
    expect(evento().categoriaFinanceira).toBe("receita_adicional_recebida");
    expect(evento({ tipo: "parcela_atrasada_recebida" }).categoriaFinanceira).toBe("recebimento_recuperado");
    expect(evento({ tipo: "medicao_pagamento_postergado" }).categoriaFinanceira).toBe("desembolso_postergado");
    expect(evento({ tipo: "compra_economia_confirmada" }).categoriaFinanceira).toBe("economia_compra");
  });

  it("exige evidencia, centavos inteiros e versao da metodologia para fato financeiro", () => {
    expect(
      montarEventoPrimario(entrada({ evidencias: [], valorCentavos: 1.5, metodologiaVersao: 0 }))
    ).toEqual({
      ok: false,
      problemas: ["evidencia_ausente", "valor_invalido", "metodologia_invalida"],
    });
  });

  it.each([0, -1, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1])("rejeita valor invalido %s", (valorCentavos) => {
    expect(montarEventoPrimario(entrada({ valorCentavos }))).toEqual({
      ok: false,
      problemas: ["valor_invalido"],
    });
  });

  it("rejeita identidade ausente, versao invalida e data que seria normalizada", () => {
    expect(
      montarEventoPrimario(entrada({ empresaId: " ", origemVersao: -1, ocorridoEm: "2026-02-30T12:00:00.000Z" }))
    ).toEqual({
      ok: false,
      problemas: ["identidade_invalida", "versao_invalida", "instante_invalido"],
    });
  });

  it("fato operacional nao vira beneficio monetario", () => {
    expect(montarEventoPrimario(entrada({ tipo: "proposta_aceita" }))).toEqual({
      ok: false,
      problemas: ["valor_nao_aplicavel"],
    });
    expect(evento({ tipo: "proposta_aceita", valorCentavos: undefined, metodologiaVersao: undefined })).toMatchObject({
      origem: "proposta",
      categoriaFinanceira: null,
      valorCentavos: null,
      metodologiaVersao: null,
    });
  });

  it("deduplica referencias e nao modifica o dado de origem", () => {
    const base = entrada();
    const resultado = evento({ evidencias: [...base.evidencias, ...base.evidencias] });
    expect(resultado.evidencias).toHaveLength(1);
    resultado.evidencias[0].id = "alterado";
    expect(base.evidencias[0].id).toBe("pagamento-1");
  });
});
