import { describe, expect, it } from "vitest";
import type { FichaEscopo } from "@/schemas/estimativaEscopo";
import { nomeDoPdf } from "@/lib/pdfMarca";
import { gerarDocumentoPdf, montarDocumento } from "./documento";

const ficha: FichaEscopo = {
  modo: "escopo",
  uf: "SP",
  regime: "onerado",
  descricao: "Muro de arrimo",
  exclusoes: ["sondagem"],
  bdiPct: 25,
  linhas: [
    {
      id: "a",
      etapa: "Estrutura",
      codigo: 1,
      descricao: "Aço",
      unidade: "KG",
      quantidade: 1000,
      origem: "premissa",
      base: "90 kg/m³",
      confirmada: true,
      precoSinapi: 10,
      mesBase: "2026-10-01",
    },
    {
      id: "b",
      etapa: "Estrutura",
      descricao: "Limpeza",
      unidade: "vb",
      quantidade: 1,
      origem: "informada",
      precoSinapi: null,
      precoInformado: 500,
    },
    {
      id: "c",
      etapa: "Terra",
      descricao: "Bota-fora",
      unidade: "M3",
      quantidade: null,
      origem: "a_definir",
      precoSinapi: null,
    },
  ],
};
const dados = { nome: "Muro 40 m", clienteNome: "Cliente", ficha };

describe("documento da estimativa por escopo", () => {
  it("leva etapas, premissas, exclusões, o não orçado e a referência", () => {
    const c = montarDocumento(dados);
    expect(c.etapas).toEqual([{ etapa: "Estrutura", total: 13125, servicos: ["Aço (1.000 KG)", "Limpeza (1 vb)"] }]);
    expect(c.total).toBe(13125);
    expect(c.premissas).toEqual(["Aço: 90 kg/m³"]);
    expect(c.exclusoes).toEqual(["sondagem"]);
    expect(c.naoOrcados).toEqual(["Bota-fora (sem quantidade)"]);
    expect(c.aviso).toContain("SINAPI SP, 10/2026");
    expect(c.aviso).toContain("preço próprio");
  });

  it("não expõe preço unitário nem BDI", () => {
    expect(JSON.stringify(montarDocumento(dados))).not.toMatch(/BDI|R\$/);
  });

  it("sem item do SINAPI não cita o SINAPI", () => {
    const so = { ...dados, ficha: { ...ficha, linhas: [ficha.linhas[1]] } };
    expect(montarDocumento(so).aviso).not.toContain("SINAPI");
  });

  it("gera o PDF, mesmo longo e com logo ilegível", async () => {
    const c = montarDocumento(dados);
    const pdf = await gerarDocumentoPdf(
      { ...c, exclusoes: Array.from({ length: 80 }, (_, i) => `item ${i}`) },
      { nome: "Escritório", logo: "data:image/png;base64,xx" }
    );
    expect(pdf.size).toBeGreaterThan(1000);
  });

  it("nome de arquivo sem acento", () => {
    expect(nomeDoPdf("estimativa", "Fundação do Galpão")).toBe("estimativa-fundacao-do-galpao.pdf");
    expect(nomeDoPdf("estimativa", "!!!")).toBe("estimativa-obra.pdf");
  });
});
