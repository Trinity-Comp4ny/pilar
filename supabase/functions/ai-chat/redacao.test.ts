import { assert, assertEquals, assertThrows } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { bancoDeTeste, escritorioDeTeste } from "../_shared/consulta-dados/banco-de-teste.ts";
import { consultarDados } from "../_shared/consulta-dados/motor.ts";
import { calcular } from "./calcular.ts";
import {
  acrescentarLacunas,
  linksInventados,
  lerNumeros,
  numerosSemOrigem,
  paraCompletar,
  pareceRecusa,
  parteQueNaoEParte,
  pontuarMilhar,
} from "./conferencia.ts";
import { instrucaoDeResposta, type Observacao } from "./investigar.ts";
import { precisaDeRevisor, responderConferido, type Revisao, SEM_RESPOSTA_SEGURA } from "./redacao.ts";

const HOJE = "2026-12-23";
const PERGUNTA = "quantos m² e quantos projetos fizemos esse ano?";

async function m2DoAno(): Promise<Observacao[]> {
  const args = {
    fonte: "projetos",
    filtros: [
      { campo: "status", op: "igual", valor: "Concluído" },
      { campo: "data_conclusao", op: "entre", valor: ["2026-01-01", "2026-12-31"] },
    ],
    medidas: [{ calculo: "somar", campo: "area_m2" }],
  };
  const { db } = bancoDeTeste(escritorioDeTeste());
  return [
    { ferramenta: "consultar_dados", args, resultado: await consultarDados({ db, empresaId: "e1", hoje: HOJE }, args) },
  ];
}
const aprova = (): Promise<Revisao> => Promise.resolve({ aprovada: true, problemas: [] });
const semBusca = () => Promise.resolve([]);
const COMPLETA =
  "Foram 3 projetos concluídos em 2026, com 1.450,5 m². 1 está sem área: [392 - Loja Centro](/projetos/p3). 1 está sem data de conclusão: [393 - Clínica Sul](/projetos/p4).";

Deno.test("lerNumeros: formatos brasileiros e por extenso", () => {
  const v = (s: string) => lerNumeros(s).map((n) => n.valor);
  assertEquals(v("22.897,16 m² em 82 projetos"), [22897.16, 82]);
  assertEquals(v("R$ 1,5 milhão e 38,9 mil"), [1500000, 38900]);
  assertEquals(v("1450.5"), [1450.5]);
  assertEquals(v("80 m2 no bloco B2"), [80], "dígito colado em letra não é número");
});

Deno.test("numerosSemOrigem: aceita o que veio da consulta e pega o inventado", async () => {
  const obs = await m2DoAno();
  const fora = (t: string) => numerosSemOrigem(t, obs, PERGUNTA, HOJE);
  assertEquals(fora(COMPLETA), []);
  assertEquals(fora("1. Entre 01/01/2026 e 31/12/2026: cerca de 1.451 m² em 3 projetos"), []);
  assertEquals(fora("Foram 1.500 m² em 3 projetos"), ["1.500"]);
  assertEquals(fora("Foram 1.450,5 m², média de 483,5 m²"), ["483,5"]);
  assertEquals(fora("Entregue em 15/09/2026"), ["15/09/2026"]);
  // Consulta que falhou não dá origem a número nenhum.
  assertEquals(numerosSemOrigem("São 42", [{ ferramenta: "x", args: { n: 42 }, erro: "falhou" }], "", HOJE), ["42"]);
});

Deno.test("linksInventados: só passa link que veio da consulta", async () => {
  const obs = await m2DoAno();
  assertEquals(linksInventados(COMPLETA, obs), []);
  assertEquals(linksInventados("[X](/projetos/zzz)", obs), ["/projetos/zzz"]);
});

Deno.test("acrescentarLacunas: avisa quando o texto esquece e não repete quando já disse", async () => {
  const obs = await m2DoAno();
  const curta = acrescentarLacunas("Foram 1.450,5 m² projetados em 2026.", obs);
  assert(curta.includes("sem área e") && curta.includes("[392 - Loja Centro](/projetos/p3)"));
  assert(curta.includes("[393 - Clínica Sul](/projetos/p4)"));
  assertEquals(acrescentarLacunas(COMPLETA, obs), COMPLETA);
  assertEquals(acrescentarLacunas("Bom dia!", obs), "Bom dia!");
  // O "1" de uma falta não vale como aviso da outra.
  const meia = acrescentarLacunas("Foram 1.450,5 m². 1 está sem área: [392 - Loja Centro](/projetos/p3).", obs);
  assert(meia.includes("Clínica Sul") && !meia.includes("estão sem área"));
});

Deno.test("fluxo: consulta simples certa sai de primeira sem revisor; com duas consultas, ele confere", async () => {
  const [uma] = await m2DoAno();
  const rodar = (observacoes: Observacao[]) =>
    responderConferido({
      pergunta: PERGUNTA,
      hoje: HOJE,
      observacoes,
      redigir: () => Promise.resolve(COMPLETA),
      revisar: aprova,
      buscarMais: semBusca,
    });
  const simples = await rodar([uma]);
  assertEquals([simples.resposta, simples.conferencia.situacao], [COMPLETA, "aprovada"]);
  assertEquals(simples.conferencia.revisor, "dispensado");
  assertEquals((await rodar([uma, uma])).conferencia.revisor, "aprovou");
});

Deno.test("fluxo: número inventado volta para correção, com o motivo", async () => {
  const correcoes: string[][] = [];
  const r = await responderConferido({
    pergunta: PERGUNTA,
    hoje: HOJE,
    observacoes: await m2DoAno(),
    redigir: (_obs, c) => {
      if (c) correcoes.push(c.problemas);
      return Promise.resolve(c ? COMPLETA : "Foram 50 mil m² em 100 projetos.");
    },
    revisar: aprova,
    buscarMais: semBusca,
  });
  assertEquals([r.resposta, r.conferencia.situacao], [COMPLETA, "corrigida"]);
  assert(correcoes[0][0].includes("50 mil") && correcoes[0][0].includes("100"));
});

Deno.test("fluxo: modelo insiste em inventar, o usuário recebe os dados e nunca o número inventado", async () => {
  const redigir = () => Promise.resolve("Foram 50 mil m².");
  const comum = { pergunta: PERGUNTA, hoje: HOJE, redigir, revisar: aprova, buscarMais: semBusca };
  const r = await responderConferido({ ...comum, observacoes: await m2DoAno() });
  assertEquals(r.conferencia.situacao, "dados_diretos");
  assert(!r.resposta.includes("50 mil") && r.resposta.includes("1.450,5") && r.resposta.includes("392 - Loja Centro"));
  assertEquals((await responderConferido({ ...comum, observacoes: [] })).resposta, SEM_RESPOSTA_SEGURA);
});

Deno.test("fluxo: 'não tenho o dado' sem ter procurado faz o revisor mandar buscar", async () => {
  const achado = await m2DoAno();
  const pedidos: string[] = [];
  const r = await responderConferido({
    pergunta: PERGUNTA,
    hoje: HOJE,
    observacoes: [],
    redigir: (obs) =>
      Promise.resolve(obs.length ? COMPLETA : "Os dados disponíveis não contêm informações sobre metragem."),
    revisar: (obs) =>
      obs.length
        ? aprova()
        : Promise.resolve({ aprovada: false, problemas: ["existe area_m2"], consultar: "somar area_m2" }),
    buscarMais: (pedido) => {
      pedidos.push(pedido);
      return Promise.resolve(achado);
    },
  });
  assertEquals([r.resposta, pedidos], [COMPLETA, ["somar area_m2"]]);
});

Deno.test("fluxo: saudação não gasta revisor; revisor fora do ar não derruba a resposta conferida", async () => {
  const falha = () => Promise.reject(new Error("fora do ar"));
  const comum = { pergunta: "oi", hoje: HOJE, revisar: falha, buscarMais: semBusca };
  const oi = await responderConferido({
    ...comum,
    observacoes: [],
    redigir: () => Promise.resolve("Oi! Como posso ajudar?"),
  });
  assertEquals(oi.conferencia.revisor, "dispensado");
  const r = await responderConferido({
    ...comum,
    observacoes: [...(await m2DoAno()), ...(await m2DoAno())],
    redigir: () => Promise.resolve(COMPLETA),
  });
  assertEquals([r.resposta, r.conferencia.situacao], [COMPLETA, "nao_conferida"]);
});

Deno.test("pareceRecusa: reconhece as frases que saíram em produção", () => {
  assert(pareceRecusa("Os dados disponíveis não contêm informações sobre a metragem quadrada (m²) dos projetos."));
  assert(pareceRecusa("Os dados disponíveis indicam que não há projetos registrados."));
  assert(!pareceRecusa("Foram 3 projetos concluídos."));
});

Deno.test("calcular: só com número que veio de consulta", async () => {
  const obs = await m2DoAno();
  const conta = (a: number, b: number) => calcular({ o_que: "m² por projeto", operacao: "dividir", a, b }, obs, "");
  assertEquals(conta(1450.5, 3).resultado, 483.5);
  assertThrows(() => conta(1500, 3), Error, "não veio de nenhuma consulta");
  assertThrows(() => conta(1450.5, 0), Error, "zero");
});

Deno.test("precisaDeRevisor: só onde o código não alcança", async () => {
  const [uma] = await m2DoAno();
  assertEquals(precisaDeRevisor([uma], COMPLETA, PERGUNTA), false, "uma consulta com o período no filtro");
  assertEquals(precisaDeRevisor([uma, uma], COMPLETA, PERGUNTA), true, "duas consultas podem trocar de lugar");
  assertEquals(precisaDeRevisor([uma], "Não há dados.", PERGUNTA), true, "recusa");
  const semPeriodo = { ...uma, args: { fonte: "projetos", medidas: [{ calculo: "somar", campo: "area_m2" }] } };
  assertEquals(precisaDeRevisor([semPeriodo], COMPLETA, PERGUNTA), true, "pediu este ano e não filtrou data");
  assertEquals(precisaDeRevisor([semPeriodo], COMPLETA, "quantos m² temos ao todo?"), false);
  assertEquals(precisaDeRevisor([], "Oi!", "oi"), false);
});

Deno.test("paraCompletar: oferece o que faltou na consulta usada, com id, e nada na que não foi usada", async () => {
  const obs = await m2DoAno();
  assertEquals(
    paraCompletar(COMPLETA, obs).map((c) => [c.fonte, c.campo, c.rotulo, c.registros]),
    [
      ["projetos", "area_m2", "área", [{ id: "p3", nome: "392 - Loja Centro" }]],
      ["projetos", "data_conclusao", "data de conclusão", [{ id: "p4", nome: "393 - Clínica Sul" }]],
    ]
  );
  assertEquals(paraCompletar("Bom dia!", obs), []);
});

Deno.test("o modelo não recebe os ids dos registros", async () => {
  assert(!instrucaoDeResposta(await m2DoAno(), "").includes('"id"'));
});

Deno.test("pontuarMilhar: só em valor, nunca em ano, código ou link", () => {
  assertEquals(pontuarMilhar("Foram 1450,5 m² e R$ 1234567,89"), "Foram 1.450,5 m² e R$ 1.234.567,89");
  assertEquals(pontuarMilhar("R$ 3000 e 22897 m²"), "R$ 3.000 e 22.897 m²");
  const intacto = "Em 2026, projeto 0390: [Casa 1450](/projetos/12345,6) somou 1.450,5 m² e 12,5%";
  assertEquals(pontuarMilhar(intacto), intacto);
});

Deno.test("fluxo: texto robótico é reescrito uma vez, e número certo nunca é descartado por estilo", async () => {
  const robotica = COMPLETA.replace("concluídos em 2026", "com status igual a Concluído");
  const observacoes = await m2DoAno();
  const rodar = (segunda: string) =>
    responderConferido({
      pergunta: PERGUNTA,
      hoje: HOJE,
      observacoes,
      redigir: (_obs, c) => Promise.resolve(c ? segunda : robotica),
      revisar: aprova,
      buscarMais: semBusca,
    });
  assertEquals((await rodar(COMPLETA)).resposta, COMPLETA);
  assertEquals((await rodar(robotica)).resposta, robotica);
});

Deno.test("parteQueNaoEParte: iniciados e concluídos são contas separadas", async () => {
  const { db } = bancoDeTeste(escritorioDeTeste());
  const consultar = async (filtros: unknown[]): Promise<Observacao> => {
    const args = { fonte: "projetos", filtros, medidas: [{ calculo: "somar", campo: "area_m2" }] };
    return {
      ferramenta: "consultar_dados",
      args,
      resultado: await consultarDados({ db, empresaId: "e1", hoje: HOJE }, args),
    };
  };
  const no2026 = (campo: string) => ({ campo, op: "entre", valor: ["2026-01-01", "2026-12-31"] });
  const iniciados = await consultar([no2026("data_inicio")]);
  const concluidos = await consultar([no2026("data_conclusao")]);
  const obs = [concluidos, iniciados];
  const errada = "Foram 3.830,5 m² em projetos iniciados em 2026, sendo 1.450,5 m² nos 3 concluídos neste ano.";
  assertEquals(parteQueNaoEParte(errada, obs), errada);
  assertEquals(parteQueNaoEParte("Foram 3.830,5 m² iniciados em 2026. Os concluídos somam 1.450,5 m².", obs), null);

  // Quando a segunda conta repete o filtro da primeira, ela é parte mesmo.
  const emAndamento = await consultar([no2026("data_inicio"), { campo: "status", op: "igual", valor: "Em andamento" }]);
  const certa = "Foram 3.830,5 m² iniciados em 2026, sendo 3.100 m² em andamento.";
  assertEquals(parteQueNaoEParte(certa, [iniciados, emAndamento]), null);

  // A resposta errada volta para o redator e não chega ao usuário.
  const boa = "Foram 3.830,5 m² em projetos iniciados em 2026. Os 3 concluídos no ano somam 1.450,5 m².";
  const r = await responderConferido({
    pergunta: "quantos m² projetamos em 2026?",
    hoje: HOJE,
    observacoes: obs,
    redigir: (_o, c) => Promise.resolve(c ? boa : errada),
    revisar: aprova,
    buscarMais: semBusca,
  });
  assertEquals([r.conferencia.situacao, r.resposta.startsWith(boa)], ["corrigida", true]);
});
