import { describe, expect, it } from "vitest";
import { DADOS_EXEMPLO } from "@/pages/inicio/painel/exemplo";
import { indicadoresDoMes } from "./indicadores";

const pega = (lista: ReturnType<typeof indicadoresDoMes>, id: string) => lista.find((i) => i.id === id);

describe("indicadoresDoMes", () => {
  it("compara com o mês anterior quando os dois têm dado", () => {
    const lista = indicadoresDoMes(DADOS_EXEMPLO);
    expect(pega(lista, "recebido")?.valor).toMatch(/186\.000/);
    expect(pega(lista, "recebido")?.nota).toMatch(/174\.000 no mês passado/);
    expect(pega(lista, "propostas")).toMatchObject({ valor: "7 de 16", nota: "6 de 10 no mês passado" });
    expect(pega(lista, "prazo")).toMatchObject({ valor: "68%", nota: "-1 ponto no mês", tom: "ruim" });
    expect(pega(lista, "projetos")).toMatchObject({ valor: "17", nota: "2 com prazo vencido", tom: "ruim" });
  });

  it("sem dado não inventa comparação nem mostra zero por cento", () => {
    const lista = indicadoresDoMes({
      ...DADOS_EXEMPLO,
      gestao: { ...DADOS_EXEMPLO.gestao, conversaoMensal: [] },
      projetos: {
        ...DADOS_EXEMPLO.projetos,
        pontualidadeMensal: [],
        totais: { ...DADOS_EXEMPLO.projetos.totais, atrasados: 0 },
      },
      obras: { ...DADOS_EXEMPLO.obras, totais: { ...DADOS_EXEMPLO.obras.totais, atrasadas: 0 } },
      financeiro: { ...DADOS_EXEMPLO.financeiro!, faturamento: [] },
    });
    expect(pega(lista, "recebido")?.nota).toBeNull();
    expect(pega(lista, "propostas")).toMatchObject({ valor: "0", nota: null });
    expect(pega(lista, "prazo")).toMatchObject({ valor: "Sem entrega", nota: null });
    expect(pega(lista, "projetos")).toMatchObject({ nota: "Nenhum com prazo vencido", tom: undefined });
    expect(pega(lista, "obras")?.nota).toBeNull();
  });

  it("quem não vê dinheiro não recebe o recebido", () => {
    expect(pega(indicadoresDoMes({ ...DADOS_EXEMPLO, financeiro: null }), "recebido")).toBeUndefined();
  });
});
