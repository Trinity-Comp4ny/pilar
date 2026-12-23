import { describe, expect, it } from "vitest";
import { lerFolha, lerNumero, montarLinhas, pedacoDoPdf, type Pedaco } from "./lerPranchas";

const FOLHA = { largura: 1000, altura: 700 };
const t = (texto: string, x: number, y: number, extra: Partial<Pedaco> = {}): Pedaco => ({
  texto,
  x,
  y,
  largura: texto.length * 5,
  altura: 10,
  giro: 0,
  ...extra,
});
const ler = (...p: Pedaco[]) => lerFolha(p, FOLHA);
const achados = (...p: Pedaco[]) => ler(...p).ambientes.map((a) => [a.nome, a.area]);

it("lê número brasileiro e com ponto decimal", () => {
  expect(["24,60", "1.250,5", "24.60", "1.250", "12"].map(lerNumero)).toEqual([24.6, 1250.5, 24.6, 1250, 12]);
});

describe("rótulo do ambiente", () => {
  it("na mesma linha, com ou sem A=", () => {
    expect(achados(t("SALA 24,60 m²", 100, 100))).toEqual([["SALA", 24.6]]);
    expect(achados(t("COZINHA A= 15,20m2", 100, 100))).toEqual([["COZINHA", 15.2]]);
  });

  it("nome em cima da área, com A=, sozinha ou depois de 'Área'", () => {
    expect(achados(t("SUÍTE MASTER", 100, 100), t("A= 17,20 m²", 103, 114))).toEqual([["SUÍTE MASTER", 17.2]]);
    expect(achados(t("QUARTO 1", 100, 100), t("13,00 m²", 100, 114))).toEqual([["QUARTO 1", 13]]);
    expect(achados(t("BANHO", 100, 100), t("Área:", 100, 114), t("4,40 m²", 100, 128))).toEqual([["BANHO", 4.4]]);
    expect(achados(t("LAVABO", 100, 100), t("Área: 2,10 m²", 100, 114))).toEqual([["LAVABO", 2.1]]);
  });

  it("no quadro, o nome fica à esquerda na mesma altura", () => {
    expect(
      achados(t("Sala", 100, 100), t("24,60 m²", 260, 100), t("Cozinha", 100, 115), t("15,20 m²", 260, 115))
    ).toEqual([
      ["Sala", 24.6],
      ["Cozinha", 15.2],
    ]);
  });

  it("quebrado em pedaços, com o 2 levantado", () => {
    const p = [
      t("SA", 100, 100, { largura: 12 }),
      t("LA", 112, 100, { largura: 12 }),
      t("24,60", 128, 100, { largura: 25 }),
      t("m", 156, 100, { largura: 8 }),
      t("2", 164, 96, { largura: 3, altura: 6 }),
    ];
    expect(achados(...p)).toEqual([["SALA", 24.6]]);
  });

  it.each([
    [90, { x: 300, y: 100 }, { x: 286, y: 100 }],
    [180, { x: 300, y: 100 }, { x: 300, y: 86 }],
    [270, { x: 300, y: 400 }, { x: 314, y: 400 }],
  ])("girado %i graus", (giro, nome, area) => {
    const r = ler(t("HALL", nome.x, nome.y, { giro }), t("5,60 m²", area.x, area.y, { giro }));
    expect(r.ambientes).toMatchObject([{ nome: "HALL", area: 5.6 }]);
    const { x, y, l, a } = r.ambientes[0].lugar;
    expect(x >= 0 && y >= 0 && x + l <= 1 && y + a <= 1 && l > 0 && a > 0).toBe(true);
  });

  it("marca o retângulo que cobre nome e área", () => {
    const [{ lugar }] = ler(t("SALA", 100, 100), t("24,60 m²", 100, 114)).ambientes;
    expect(lugar.x).toBeCloseTo(0.1);
    expect(lugar.y).toBeCloseTo(90 / 700);
    expect(lugar.l).toBeCloseTo(0.04);
    expect(lugar.a).toBeCloseTo(24 / 700);
  });
});

describe("o que não é ambiente", () => {
  it("terreno, taxa, pé-direito, medida linear, área sem nome e frase longa ficam de fora", () => {
    expect(
      achados(
        t("TERRENO 360,00 m²", 100, 50),
        t("TAXA DE OCUPAÇÃO 45,00 m²", 100, 90),
        t("TERRENO.......264,00 m²", 100, 130),
        t("PD: 2,80 m", 100, 170),
        t("99,00 m²", 700, 210),
        t("SALA 0,10 m²", 100, 250),
        t("Instale o piso conforme o memorial e considere 999 m²", 100, 290)
      )
    ).toEqual([]);
  });

  it("área externa vem marcada como externa", () => {
    expect(ler(t("PISCINA 32,00 m²", 100, 100)).ambientes[0].externo).toBe(true);
  });
});

it("acha a área construída na linha ou ao lado, e fica com a maior", () => {
  expect(ler(t("ÁREA CONSTRUÍDA 98,30 m²", 100, 100), t("ÁREA TOTAL CONSTRUÍDA: 168,70 m²", 100, 130)).construida).toBe(
    168.7
  );
  expect(ler(t("Total construído", 100, 100), t("Área construída", 100, 130), t("1.168,70", 300, 130)).construida).toBe(
    1168.7
  );
  expect(ler(t("SALA 24,60 m²", 100, 100)).construida).toBeNull();
});

it("folha quase sem letra conta como sem texto", () => {
  expect(ler(t("A1", 10, 10)).temTexto).toBe(false);
  expect(ler(t("PLANTA BAIXA DO PAVIMENTO TÉRREO", 10, 10)).temTexto).toBe(true);
});

it("colunas distantes não viram a mesma linha", () => {
  expect(montarLinhas([t("Sala", 100, 100), t("Cozinha", 200, 100)])).toHaveLength(2);
});

it("folha com milhares de textos não trava", () => {
  const muitos = Array.from({ length: 12000 }, (_, i) => t(`x${i}`, (i * 37) % 3000, ((i * 53) % 2000) + 10));
  const antes = performance.now();
  lerFolha(muitos, { largura: 3000, altura: 2000 });
  expect(performance.now() - antes).toBeLessThan(5000);
});

describe("pedacoDoPdf", () => {
  // Página de 700 de altura, sem rotação: o y do PDF sobe, o da tela desce.
  const pagina = [1, 0, 0, -1, 0, 700];
  it("leva o texto do PDF para a posição na folha", () => {
    expect(pedacoDoPdf({ str: "SALA", transform: [10, 0, 0, 10, 100, 600], width: 22 }, pagina)).toEqual({
      texto: "SALA",
      x: 100,
      y: 100,
      largura: 22,
      altura: 10,
      giro: 0,
    });
  });
  it("reconhece texto que sobe na folha e descarta inclinado e vazio", () => {
    expect(pedacoDoPdf({ str: "HALL", transform: [0, 10, -10, 0, 100, 600], width: 22 }, pagina)?.giro).toBe(270);
    expect(pedacoDoPdf({ str: "2,45", transform: [7, 7, -7, 7, 100, 600], width: 22 }, pagina)).toBeNull();
    expect(pedacoDoPdf({ str: " ", transform: [10, 0, 0, 10, 0, 0], width: 3 }, pagina)).toBeNull();
  });
});
