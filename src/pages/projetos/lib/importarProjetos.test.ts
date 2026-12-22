import { describe, expect, it } from "vitest";
import { lerCsv } from "@/lib/planilha";
import type { FluxoDisciplinaTemplate } from "@/types/fluxoDisciplinas";
import {
  MAX_PROJETOS,
  MODELO_PROJETOS_CSV,
  lerDisciplinas,
  lerNumero,
  lerProjetosDaPlanilha,
  montarDisciplinas,
  projetoDaProposta,
  type PropostaLida,
} from "./importarProjetos";

const HOJE = "2026-12-22";
const ler = (linhas: Parameters<typeof lerProjetosDaPlanilha>[0], existentes: string[] = []) =>
  lerProjetosDaPlanilha(linhas, existentes, HOJE);

describe("lerProjetosDaPlanilha", () => {
  it("lê o próprio modelo sem nenhum aviso", () => {
    const { projetos, erro } = ler(lerCsv(MODELO_PROJETOS_CSV));
    expect(erro).toBeNull();
    expect(projetos.map((p) => p.avisos)).toEqual([[], []]);
    expect(projetos[0]).toMatchObject({
      nome: "Casa de exemplo",
      cliente: "Cliente de exemplo",
      status: "Em andamento",
      inicio: "2026-01-05",
      previsao: "2026-04-30",
      valor: 48000,
      local: "São Paulo, SP",
      area: 320,
      disciplinas: ["Arquitetura", "Estrutural"],
    });
    expect(projetos[1]).toMatchObject({ status: "Planejamento", inicio: null, valor: 12500 });
  });

  it("acha o cabeçalho abaixo do título e pula linha vazia e total", () => {
    const { projetos } = ler([
      ["PROJETOS", ""],
      ["", ""],
      ["Nome do Projeto", "Valor (R$)"],
      ["Casa A", 1000],
      ["", ""],
      ["Total", 1000],
    ]);
    expect(projetos.map((p) => [p.nome, p.valor])).toEqual([["Casa A", 1000]]);
  });

  it("explica o que fazer quando não há colunas ou projetos", () => {
    expect(ler([["a", "b"]]).erro).toContain("Não achei as colunas");
    expect(ler([]).erro).toContain("Não achei as colunas");
    expect(ler([["Projeto", "Cliente"]]).erro).toContain("nenhum projeto");
    const muitos = Array.from({ length: MAX_PROJETOS + 1 }, (_, i) => [`P${i}`, "C"]);
    expect(ler([["Projeto", "Cliente"], ...muitos])).toMatchObject({ projetos: [] });
  });

  it("aponta repetido na Pilar e dentro da planilha, sem ligar para acento", () => {
    const { projetos } = ler(
      [
        ["Projeto", "Cliente"],
        ["Edificio Aurora", "A"],
        ["Casa", "B"],
        ["CASA", "C"],
      ],
      ["Edifício Aurora"]
    );
    expect(projetos.map((p) => p.repetido)).toEqual([true, false, true]);
  });

  it.each([
    ["Concluído", "Concluído"],
    ["Entregue", "Concluído"],
    ["Não concluído", "Em andamento"],
    ["Não iniciado", "Planejamento"],
    ["A iniciar", "Planejamento"],
    ["Em execução", "Em andamento"],
    ["Em revisão", "Revisão"],
    ["Cancelada", "Cancelado"],
  ])("situação %s vira %s", (escrita, esperado) => {
    const [p] = ler([
      ["Projeto", "Status"],
      ["X", escrita],
    ]).projetos;
    expect(p.status).toBe(esperado);
    expect(p.avisos).toEqual([]);
  });

  it("avisa o que não entendeu em vez de inventar", () => {
    const [p] = ler([
      ["Projeto", "Status", "Início", "Prazo", "Valor"],
      ["X", "Pausado", "10/05/2026", "01/02/2026", "a combinar"],
    ]).projetos;
    expect(p).toMatchObject({ status: "Em andamento", previsao: null, valor: null });
    expect(p.avisos).toHaveLength(3);
    const [q] = ler([
      ["Projeto", "Status", "Prazo"],
      ["Y", "Zebra", "mês que vem"],
    ]).projetos;
    expect(q.avisos).toEqual(['Prazo "mês que vem" não é uma data.', 'Situação "Zebra" não reconhecida.']);
  });

  it("sem situação, o início diz se já começou", () => {
    const { projetos } = ler([
      ["Projeto", "Início"],
      ["A", "01/12/2026"],
      ["B", "01/02/2027"],
      ["C", ""],
    ]);
    expect(projetos.map((p) => p.status)).toEqual(["Em andamento", "Planejamento", "Planejamento"]);
  });
});

it.each([
  ["R$ 48.000,00", 48000],
  ["48.000", 48000],
  ["1.250.000", 1250000],
  ["48000", 48000],
  ["1.250,5 m²", 1250.5],
  ["320 m2", 320],
  [99.999, 100],
  ["-10", null],
  [-10, null],
  ["a combinar", null],
  ["", null],
])("lerNumero(%s)", (entrada, esperado) => {
  expect(lerNumero(entrada)).toBe(esperado);
});

it("disciplinas separadas e sem repetição", () => {
  expect(lerDisciplinas("Arquitetura, estrutural; ESTRUTURAL / Água e esgoto")).toEqual([
    "Arquitetura",
    "estrutural",
    "Água e esgoto",
  ]);
});

describe("projetoDaProposta", () => {
  const vazia: PropostaLida = {
    nome: null,
    cliente: null,
    local: null,
    area_m2: null,
    valor: null,
    data_inicio: null,
    data_previsao: null,
    prazo_dias: null,
    disciplinas: [],
  };

  it("sem data de início, conta o prazo a partir de hoje", () => {
    const p = projetoDaProposta({ ...vazia, nome: "Retrofit", cliente: "C", valor: 10, prazo_dias: 30 }, [], HOJE);
    expect(p).toMatchObject({ inicio: HOJE, previsao: "2027-01-21", status: "Em andamento", avisos: [] });
  });

  it("diz o que não achou e ignora entrega antes do início", () => {
    const p = projetoDaProposta({ ...vazia, data_inicio: "2027-02-01", data_previsao: "2027-01-01" }, [], HOJE);
    expect(p).toMatchObject({ nome: "", previsao: null, status: "Planejamento" });
    expect(p.avisos).toEqual(["Não achei no documento: cliente, valor, prazo."]);
  });
});

describe("montarDisciplinas", () => {
  const fluxo: FluxoDisciplinaTemplate[] = [
    { nome: "Arquitetura", ordem: 1, checklist_padrao: [{ texto: "Estudo", duracao_dias_uteis: 5 }] },
    { nome: "Estrutural", ordem: 2, duracao_dias_uteis: 3 },
  ];
  const projeto = {
    disciplinas: ["estrutural", "ARQUITETURA", "Paisagismo"],
    inicio: HOJE,
    status: "Em andamento",
  } as const;

  it("usa tarefas, ordem e prazo do fluxo parecido; a que falta vai para o fim", () => {
    const r = montarDisciplinas({ ...projeto, disciplinas: [...projeto.disciplinas] }, [[], fluxo], HOJE);
    expect(r.map((d) => [d.nome, d.ordem_etapa])).toEqual([
      ["Estrutural", 2],
      ["Arquitetura", 1],
      ["Paisagismo", 5],
    ]);
    expect(r[1]).toMatchObject({ data_inicio: HOJE, checklist_padrao: [{ texto: "Estudo" }] });
    expect(r[0].data_inicio).toBe(r[1].data_fim);
  });

  it("projeto que já começou não ganha datas: nasceria atrasado", () => {
    const r = montarDisciplinas({ ...projeto, disciplinas: ["Arquitetura"], inicio: "2026-01-05" }, [fluxo], HOJE);
    expect(r[0]).toMatchObject({ data_inicio: null, data_fim: null });
  });

  it("projeto concluído traz as disciplinas concluídas, sem tarefas em aberto", () => {
    const r = montarDisciplinas({ disciplinas: ["Arquitetura"], inicio: null, status: "Concluído" }, [fluxo], HOJE);
    expect(r[0].status).toBe("Concluído");
    expect(r[0].checklist_padrao).toBeUndefined();
  });
});
