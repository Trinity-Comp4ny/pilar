import { describe, expect, it } from "vitest";
import type { Planta } from "@/lib/planta";
import { ambientesQueFaltam, montarPassaporte, quemFezDasFrentes, type DadosPassaporte } from "./conteudo";
import { ambiente, foto, item, obraExemplo } from "./exemplos.fixture";

const dados: DadosPassaporte = {
  ambientes: [
    ambiente("a1", "Cozinha", { pavimento: "Térreo", area_m2: 18, observacoes: " Três caixas no depósito. " }),
    ambiente("a2", "Banho", { pavimento: "Térreo" }),
    ambiente("a3", "banho", { pavimento: "Superior" }),
    ambiente("a4", "Varanda"),
  ],
  itens: [
    item("equipe", "Hidráulica", { responsavel: "Hidro Souza", contato: "(11) 90000-0000" }),
    item("material", "Porcelanato", { ambiente_id: "a1", onde: "Piso", referencia: "Portobello" }),
    item("garantia", "Telhado", {}),
    item("garantia", "Box", { ambiente_id: "a2", responsavel: "Veda Bem", vale_ate: "2031-12-10" }),
    item("garantia", "Bancada", { ambiente_id: "a1", vale_ate: "2027-12-10" }),
    item("manutencao", "Rejunte", { ambiente_id: "a3", frequencia: "uma vez por ano" }),
  ],
  fotos: [
    foto("f0", null, "capa.jpg"),
    foto("f1", "a1", "1.jpg", "Parede da pia"),
    foto("f2", "a1", "2.jpg", "Parede da pia"),
    foto("f3", "a1", "3.jpg", null),
  ],
};

describe("montarPassaporte", () => {
  const c = montarPassaporte(obraExemplo, dados);

  it("capa: situação, foto, números e quem fez, com o responsável primeiro", () => {
    expect(c.situacao).toBe("Entregue em 18/03/2027 · Rua das Acácias, 120, São Paulo");
    expect(c.capa).toBe("capa.jpg");
    expect(c.numeros).toEqual([
      { valor: 4, rotulo: "ambientes" },
      { valor: 3, rotulo: "fotos antes de fechar" },
      { valor: 3, rotulo: "garantias" },
    ]);
    expect(c.quemFez).toEqual([
      ["Responsável", "Marina Duarte"],
      ["Hidráulica", "Hidro Souza · (11) 90000-0000"],
    ]);
  });

  it("página do ambiente junta fotos de mesma legenda e data", () => {
    expect(c.ambientes[0]).toEqual({
      id: "a1",
      nome: "Cozinha",
      rotulo: "Cozinha",
      resumo: "3 fotos · 2 itens",
      detalhe: "Térreo · 18 m²",
      fotos: [
        { paths: ["1.jpg", "2.jpg"], legenda: "Parede da pia", data: "26/11/2026" },
        { paths: ["3.jpg"], legenda: "", data: "26/11/2026" },
      ],
      materiais: [["Piso", "Porcelanato", "Portobello"]],
      garantias: [["Bancada", "", "até 10/12/2027"]],
      manutencao: [],
      observacoes: "Três caixas no depósito.",
    });
  });

  it("garantias por vencimento, sem data no fim, e nome repetido leva o pavimento", () => {
    expect(c.garantias.map((g) => [g[0], g[1]])).toEqual([
      ["Bancada", "Cozinha"],
      ["Box", "Banho (Térreo)"],
      ["Telhado", "Obra toda"],
    ]);
    expect(c.manutencao).toEqual([["Rejunte", "banho (Superior)", "uma vez por ano"]]);
  });

  it("ambiente sem nada não some: é listado como sem registro", () => {
    expect(c.ambientes.map((a) => a.nome)).toEqual(["Cozinha", "Banho", "banho"]);
    expect(c.semRegistro).toEqual(["Varanda"]);
  });

  it("obra em andamento diz que a entrega é prevista e não repete a cidade do endereço", () => {
    const obra = { ...obraExemplo, data_fim_real: null, localizacao: "Rua A, São Paulo", responsavel: null };
    const vazio = montarPassaporte(obra, { ambientes: [], itens: [], fotos: [] });
    expect(vazio.situacao).toBe("Entrega prevista para 20/03/2027 · Rua A, São Paulo");
    expect(vazio.quemFez).toEqual([]);
    expect(vazio.capa).toBeNull();
    const semData = { ...obra, data_fim_prevista: null, localizacao: null, cidade: null };
    expect(montarPassaporte(semData, { ambientes: [], itens: [], fotos: [] }).situacao).toBe("");
  });

  it("um de cada vai no singular", () => {
    const um = montarPassaporte(obraExemplo, {
      ambientes: [dados.ambientes[0]],
      itens: [dados.itens[4]],
      fotos: [dados.fotos[1]],
    });
    expect(um.numeros.map((n) => n.rotulo)).toEqual(["ambiente", "foto antes de fechar", "garantia"]);
  });
});

describe("ambientesQueFaltam", () => {
  const comodo = (n: string, x: number, a: number | null = null) => ({ n, a, x, y: 0 });
  const planta = {
    obra: "o1",
    pavs: [
      { nome: "Térreo", base: [], comodos: [comodo("Quarto", 0, 12), comodo("Quarto", 9), comodo("BH", 20, 4)] },
      { nome: "Cobertura", base: [], comodos: [] },
    ],
  } as unknown as Planta;
  const nomes = [{ pavimento: "Térreo", nome_lido: "BH", x: 20, y: 0, nome: "Banho 1" }];

  it("traz com o nome que o escritório deu e a área", () => {
    expect(ambientesQueFaltam(planta, nomes, [])).toEqual([
      { nome: "Quarto", pavimento: "Térreo", area_m2: 12 },
      { nome: "Quarto", pavimento: "Térreo", area_m2: null },
      { nome: "Banho 1", pavimento: "Térreo", area_m2: 4 },
    ]);
  });

  it("com um dos dois quartos no passaporte, falta o outro", () => {
    const atuais = [
      { nome: "quarto", pavimento: "Térreo" },
      { nome: "Banho 1", pavimento: "Térreo" },
    ];
    expect(ambientesQueFaltam(planta, nomes, atuais)).toEqual([{ nome: "Quarto", pavimento: "Térreo", area_m2: null }]);
  });
});

describe("quemFezDasFrentes", () => {
  it("um por fornecedor, com os serviços dele, sem repetir quem já está", () => {
    const hidro = { nome: "Hidro Souza", telefone: "11 9" };
    const novos = quemFezDasFrentes(
      [
        { nome: "Hidráulica", fornecedor: hidro },
        { nome: "Louças", fornecedor: hidro },
        { nome: "Pintura", fornecedor: { nome: "Cores", telefone: null } },
        { nome: "Elétrica", fornecedor: { nome: "Elétrica Norte", telefone: null } },
        { nome: "Limpeza", fornecedor: null },
      ],
      [item("equipe", "Pintura", { responsavel: "cores" })]
    );
    expect(novos).toEqual([
      { titulo: "Hidráulica, Louças", responsavel: "Hidro Souza", contato: "11 9" },
      { titulo: "Elétrica", responsavel: "Elétrica Norte", contato: null },
    ]);
  });
});
