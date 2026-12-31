import { assert, assertEquals, assertRejects } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { bancoDeTeste, escritorioDeTeste } from "./banco-de-teste.ts";
import { catalogoPara, descreverCatalogo, FONTES, RELACOES } from "./catalogo.ts";
import { consultarDados, ErroDeConsulta } from "./motor.ts";

const HOJE = "2026-12-23";
const ANO = ["2026-01-01", "2026-12-31"];

function rodar(consulta: unknown, acessos = {}, tabelas = escritorioDeTeste()) {
  const { db, leituras } = bancoDeTeste(tabelas, acessos);
  return { r: consultarDados({ db, empresaId: "e1", hoje: HOJE }, consulta), leituras };
}
const erroDe = async (consulta: unknown, acessos = {}) =>
  (await assertRejects(() => rodar(consulta, acessos).r, ErroDeConsulta)) as unknown as Error;

const M2_DO_ANO = {
  fonte: "projetos",
  filtros: [
    { campo: "status", op: "igual", valor: "Concluído" },
    { campo: "data_conclusao", op: "entre", valor: ANO },
  ],
  medidas: [{ calculo: "somar", campo: "area_m2" }],
};

Deno.test("m² do ano: soma, conta e aponta projeto sem área e concluído sem data", async () => {
  const r = await rodar(M2_DO_ANO).r;
  assertEquals(r.total, 3);
  assertEquals(r.medidas, { somar_area_m2: 1450.5 });
  assertEquals(
    r.lacunas.map((l) => [l.campo, l.quantidade, l.registros]),
    [
      ["area_m2", 1, [{ id: "p3", nome: "392 - Loja Centro", link: "/projetos/p3" }]],
      ["data_conclusao", 1, [{ id: "p4", nome: "393 - Clínica Sul", link: "/projetos/p4" }]],
    ]
  );
  assert(r.criterio.includes("data de conclusão entre 01/01/2026 e 31/12/2026"));
});

Deno.test("projeto em andamento sem conclusão não é lacuna: ainda não tinha que ter data", async () => {
  const r = await rodar({ fonte: "projetos", filtros: [{ campo: "data_conclusao", op: "entre", valor: ANO }] }).r;
  assertEquals(
    r.lacunas.flatMap((l) => l.registros.map((x) => x.nome)),
    ["393 - Clínica Sul"]
  );
});

Deno.test("excluído e outro escritório nunca entram", async () => {
  const r = await rodar({ fonte: "projetos", listar: { campos: ["cliente"], limite: 50 } }).r;
  assertEquals(r.total, 6);
  assert(!JSON.stringify(r).includes("outro escritório"));
  const d = await rodar({ fonte: "disciplinas", medidas: [{ calculo: "somar", campo: "horas_estimadas" }] }).r;
  assertEquals([d.total, d.medidas.somar_horas_estimadas], [2, 120], "disciplina de projeto excluído fica fora");
});

Deno.test(
  "financeiro: centavos exatos, sem cancelado, fatura e transferência, e receita não soma com despesa",
  async () => {
    const soma = { medidas: [{ calculo: "somar", campo: "valor" }] };
    const r = await rodar({ fonte: "lancamentos", ...soma, agrupar_por: [{ campo: "tipo" }] }).r;
    assertEquals(
      r.grupos?.map((g) => [g.grupo.tipo, g.medidas.somar_valor]),
      [
        ["receita", 20000],
        ["despesa", 3000],
      ]
    );
    assert((await erroDe({ fonte: "lancamentos", ...soma })).message.includes('agrupe por "tipo"'));
  }
);

Deno.test("sem acesso ao financeiro vira aviso, nunca zero, e o valor nem é lido", async () => {
  const semDinheiro = { financeiro: false };
  assert((await erroDe({ fonte: "lancamentos" }, semDinheiro)).message.startsWith("SEM ACESSO"));
  const contrato = { fonte: "projetos", medidas: [{ calculo: "somar", campo: "valor_contrato" }] };
  assert((await erroDe(contrato, semDinheiro)).message.startsWith("SEM ACESSO"));
  // A área do mesmo projeto continua respondível.
  const { r, leituras } = rodar(M2_DO_ANO, semDinheiro);
  assertEquals((await r).medidas.somar_area_m2, 1450.5);
  assert(!leituras.some((l) => l.colunas.includes("valor_contrato")));
  assert((await erroDe({ fonte: "leads" }, { modulos: ["projetos"] })).message.startsWith("SEM ACESSO"));
});

Deno.test("agrupa por mês em ordem e por texto sem diferenciar grafia", async () => {
  const r = await rodar({ ...M2_DO_ANO, agrupar_por: [{ campo: "data_conclusao", por: "mes" }] }).r;
  assertEquals(
    r.grupos?.map((g) => [g.grupo.data_conclusao, g.medidas.somar_area_m2]),
    [
      ["02/2026", 1200],
      ["05/2026", 250.5],
      ["06/2026", null],
    ]
  );
  const d = await rodar({ fonte: "disciplinas", agrupar_por: [{ campo: "status" }] }).r;
  assertEquals(d.grupos?.length, 1);
});

Deno.test("unidades diferentes não se somam", async () => {
  const c = { fonte: "movimentos_de_material", medidas: [{ calculo: "somar", campo: "quantidade" }] };
  assert((await erroDe(c)).message.includes('"material"'));
  const r = await rodar({ ...c, agrupar_por: [{ campo: "material" }] }).r;
  assertEquals(
    r.grupos?.map((g) => g.medidas.somar_quantidade),
    [100, 6.5]
  );
  assertEquals(r.medidas, {});
});

Deno.test("data com hora conta no dia do escritório, não no UTC", async () => {
  const r = await rodar({
    fonte: "propostas",
    filtros: [{ campo: "criada_em", op: "entre", valor: ANO }],
  }).r;
  assertEquals(r.total, 2, "a das 22h de 31/12/2025 em Brasília é de 2025");
});

Deno.test("vazio acha zero que quer dizer não preenchido; média ignora quem não tem o dado", async () => {
  const r = await rodar({ fonte: "projetos", filtros: [{ campo: "area_m2", op: "vazio" }] }).r;
  assertEquals(r.total, 1);
  const m = await rodar({ ...M2_DO_ANO, medidas: [{ calculo: "media", campo: "area_m2" }] }).r;
  assertEquals(m.medidas.media_area_m2, 725.25);
});

Deno.test("campos calculados: atraso e dias além da previsão", async () => {
  const r = await rodar({ fonte: "projetos", filtros: [{ campo: "atrasado", op: "igual", valor: true }] }).r;
  assertEquals(r.total, 1);
  const d = await rodar({
    fonte: "projetos",
    filtros: [{ campo: "nome", op: "contem", valor: "galpao" }],
    listar: { campos: ["cliente", "dias_alem_da_previsao"] },
  }).r;
  assertEquals(d.linhas, [
    { nome: "391 - Galpão Norte", cliente: "Construtora Norte", dias_alem_da_previsao: -9, link: "/projetos/p2" },
  ]);
});

Deno.test("lê todas as páginas, mesmo quando o servidor devolve menos que o pedido", async () => {
  const projetos_safe = Array.from({ length: 2350 }, (_, i) => ({
    id: String(i).padStart(5, "0"),
    empresa_id: "e1",
    nome: `P${i}`,
    status: "Concluído",
    area_m2: 1.1,
  }));
  const { db } = bancoDeTeste({ projetos_safe }, {}, 500);
  const r = await consultarDados(
    { db, empresaId: "e1", hoje: HOJE },
    { fonte: "projetos", medidas: [{ calculo: "somar", campo: "area_m2" }] }
  );
  assertEquals([r.total, r.medidas.somar_area_m2], [2350, 2585]);
});

Deno.test("volume acima do teto recusa em vez de somar uma parte", async () => {
  const projetos_safe = Array.from({ length: 20_001 }, (_, i) => ({ id: String(i), empresa_id: "e1" }));
  const { db } = bancoDeTeste({ projetos_safe });
  await assertRejects(() => consultarDados({ db, empresaId: "e1" }, { fonte: "projetos" }), ErroDeConsulta);
});

Deno.test("pedido fora do catálogo é recusado com a dica, sem tocar o banco", async () => {
  const casos: [unknown, string][] = [
    [{ fonte: "senhas" }, "Fontes:"],
    [{ fonte: "constructor" }, "Fontes:"],
    [{ fonte: "projetos", filtros: [{ campo: "toString", op: "vazio" }] }, "Campos:"],
    [{ fonte: "projetos", filtros: [{ campo: "status", op: "igual", valor: "Pronto" }] }, "Valores:"],
    [{ fonte: "projetos", filtros: [{ campo: "data_inicio", op: "maior", valor: "2026" }] }, "AAAA-MM-DD"],
    [{ fonte: "projetos", medidas: [{ calculo: "somar", campo: "nome" }] }, "Não dá para calcular"],
  ];
  for (const [consulta, dica] of casos) {
    const { r, leituras } = rodar(consulta);
    const e = (await assertRejects(() => r, ErroDeConsulta)) as unknown as Error;
    assert(e.message.includes(dica), e.message);
    assertEquals(leituras.length, 0);
  }
});

Deno.test("catálogo: sem dado sensível, e dinheiro sempre com trava (exceto o valor da proposta, como no app)", () => {
  const proibido = /cpf|cnpj|\brg\b|pix|banc[aá]ri|token|path|caminho|pis_nit|endereco/i;
  for (const [nome, f] of Object.entries(FONTES)) {
    assert(f.campos[f.rotulo], `${nome}: rótulo inexistente`);
    if (f.unidade) assert(f.campos[f.unidade.campo], nome);
    for (const [campo, c] of Object.entries(f.campos)) {
      assert(!proibido.test(`${campo} ${c.coluna ?? ""}`), `${nome}.${campo}`);
      if (c.tipo === "dinheiro" && `${nome}.${campo}` !== "propostas.valor_proposto") {
        assert(c.restrito, `${nome}.${campo} sem trava`);
      }
      if (c.nomeDe) assert(RELACOES[c.nomeDe], `${nome}.${campo}`);
    }
  }
});

Deno.test("frase da lacuna concorda no singular e no plural", async () => {
  const uma = await rodar(M2_DO_ANO).r;
  assertEquals(uma.lacunas[0].explicacao, "1 de 3 projetos está sem área e não entrou no cálculo.");
  assert(uma.lacunas[1].explicacao.startsWith("1 projeto está sem data de conclusão"));
  const tabelas = escritorioDeTeste();
  tabelas.projetos_safe[0].area_m2 = null;
  const duas = await rodar(M2_DO_ANO, {}, tabelas).r;
  assertEquals(duas.lacunas[0].explicacao, "2 de 3 projetos estão sem área e não entraram no cálculo.");
});

Deno.test("saldo das contas soma e some para quem não vê financeiro", async () => {
  const c = { fonte: "contas", medidas: [{ calculo: "somar", campo: "saldo_atual" }] };
  assertEquals((await rodar(c).r).medidas.somar_saldo_atual, 17500);
  assert((await erroDe(c, { financeiro: false })).message.startsWith("SEM ACESSO"));
});

Deno.test("endereço do app entra nos links quando a resposta sai da Pilar", async () => {
  const { db } = bancoDeTeste(escritorioDeTeste());
  const r = await consultarDados(
    { db, empresaId: "e1", hoje: HOJE, app: "https://app.exemplo" },
    { ...M2_DO_ANO, listar: { limite: 1 } }
  );
  assert(String(r.linhas?.[0].link).startsWith("https://app.exemplo/projetos/"));
  assertEquals(r.lacunas[0].registros[0].link, "https://app.exemplo/projetos/p3");
});

Deno.test("catálogo por área: a área vem por extenso, as outras só com nomes, e nenhuma fonte some", () => {
  const texto = catalogoPara("financeiro");
  for (const n of Object.keys(FONTES)) assert(texto.includes(`- ${n}:`), n);
  assert(texto.includes("Como usar: Sempre filtre") && texto.includes("rascunho|enviada|aceita"));
  assert(!texto.includes(FONTES.projetos.orientacao!), "orientação de outra área não vai");
  assert(texto.length < descreverCatalogo().length * 0.85);
  assertEquals(catalogoPara("geral"), descreverCatalogo());
});

Deno.test("agrupado por tipo já traz entrada menos saída", async () => {
  const r = await rodar({
    fonte: "lancamentos",
    filtros: [{ campo: "quitado", op: "igual", valor: true }],
    medidas: [{ calculo: "somar", campo: "valor" }],
    agrupar_por: [{ campo: "tipo" }],
  }).r;
  assertEquals(r.diferenca, { "receita menos despesa (valor)": 7000.1 });
  assertEquals(r.medidas, {}, "receita somada com despesa não pode sair como total");
});

Deno.test("resultado vazio diz qual filtro zerou a conta", async () => {
  const r = await rodar({
    fonte: "propostas",
    filtros: [
      { campo: "status", op: "igual", valor: "aceita" },
      { campo: "contrato_assinado", op: "igual", valor: true },
    ],
  }).r;
  assertEquals(r.total, 0);
  assertEquals(
    r.sem_cada_filtro?.map((x) => x.total),
    [0, 2]
  );
});

Deno.test("nome incompleto acha o registro e diz qual foi; nome exato continua exato", async () => {
  const previsto = (obra: string) =>
    rodar({
      fonte: "orcamento_da_obra",
      filtros: [{ campo: "obra", op: "igual", valor: obra }],
      medidas: [{ calculo: "somar", campo: "valor_previsto" }],
    }).r;
  const parcial = await previsto("aurora");
  assertEquals([parcial.medidas.somar_valor_previsto, parcial.encontrados], [80000, { obra: ["Obra Aurora"] }]);
  assertEquals((await previsto("Obra Aurora")).encontrados, undefined);
  assertEquals((await previsto("Horizonte")).total, 0);
});

Deno.test("filtro de sim ou não aceita as palavras que o próprio resultado mostra", async () => {
  const quitados = async (valor: unknown) =>
    (await rodar({ fonte: "lancamentos", filtros: [{ campo: "quitado", op: "igual", valor }] }).r).total;
  const [sim, nao] = [await quitados(true), await quitados(false)];
  assertEquals([sim > 0, nao > 0, sim !== nao], [true, true, true]);
  assertEquals([await quitados("sim"), await quitados("Não"), await quitados("true")], [sim, nao, sim]);
});

Deno.test("confirmações de disciplina: com quem está, o que falta responder e nada de projeto excluído", async () => {
  const base = { empresa_id: "e1", origem: "pilar", pedido_em: "2026-12-21" };
  const tabelas = {
    ...escritorioDeTeste(),
    disciplina_confirmacoes: [
      { ...base, id: "k1", disciplina_id: "d1", projeto_id: "p5", pedido_a: null },
      {
        ...base,
        id: "k2",
        disciplina_id: "d2",
        projeto_id: "p5",
        pedido_a: "u1",
        respondido_em: "2026-12-22T15:00:00Z",
        resposta: "em_revisao",
      },
      { ...base, id: "k3", disciplina_id: "d3", projeto_id: "p7", pedido_a: null },
    ],
  };
  const r = await rodar(
    { fonte: "confirmacoes_de_disciplina", listar: { campos: ["situacao", "com_quem", "resposta"] } },
    {},
    tabelas
  ).r;
  assertEquals(r.total, 2);
  assertEquals((r.linhas ?? []).map((l) => [l.situacao, l.com_quem, l.resposta]).sort(), [
    ["aguardando", "administrador", null],
    ["respondida", "responsavel", "em_revisao"],
  ]);
});
