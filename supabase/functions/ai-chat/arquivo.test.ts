import { assert, assertEquals, assertThrows } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import {
  type Arquivo,
  ArquivoSchema,
  comAvisoDeArquivos,
  comConteudoDosArquivos,
  consultarTabela,
  FERRAMENTA_ARQUIVO,
  lerArquivos,
  numeroDaCelula,
  TEXTO_NA_PERGUNTA,
  trechosPara,
} from "./arquivo.ts";
import { calcular } from "./calcular.ts";
import { numerosSemOrigem } from "./conferencia.ts";
import { fontesUsadas } from "./etapas.ts";
import { instrucaoDeResposta, investigar, mensagemPlanejador } from "./investigar.ts";
import { RequestSchema } from "./schemas.ts";

const GASTOS: Arquivo = {
  formato: "tabela",
  nome: "gastos.xlsx",
  colunas: ["Data", "Fornecedor", "Valor"],
  linhas: [
    ["2026-12-01", "Papelaria Fictícia", -389],
    ["2026-12-15", "Gráfica Exemplo", "R$ 1.220,50"],
    ["10/01/2027", "papelaria ficticia", 100],
    ["2027-01-20", "Gráfica Exemplo", null],
  ],
  total_linhas: 4,
};
const CONTRATO: Arquivo = {
  formato: "texto",
  nome: "contrato.pdf",
  texto: "Valor de R$ 86.500,00 em 120 dias. Multa de 2% por atraso.",
};
const rodar = (args: Record<string, unknown>, arquivos = [GASTOS]) => consultarTabela(arquivos, args);

Deno.test("numeroDaCelula: valor brasileiro, negativo e o que não é número", () => {
  assertEquals(
    ["R$ 1.234,56", "-389", "R$ -20,00", "(300,00)", "1234.56", "1.234", "12%", 7].map(numeroDaCelula),
    [1234.56, -389, -20, -300, 1234.56, 1234, 12, 7]
  );
  assertEquals(["a combinar", "", null, "2026-12-01"].map(numeroDaCelula)[0], null);
  assertEquals(numeroDaCelula(null), null);
});

Deno.test("soma por código e diz quantas linhas não têm número", () => {
  assertEquals(rodar({ medidas: [{ calculo: "somar", coluna: "valor" }] }), {
    arquivo: "gastos.xlsx",
    total: 4,
    medidas: [{ calculo: "somar", coluna: "Valor", valor: 931.5, linhas_sem_numero: 1 }],
  });
});

Deno.test("filtra por data nos dois formatos, por texto sem acento e por valor", () => {
  const f = (coluna: string, op: string, valor?: unknown) => rodar({ filtros: [{ coluna, op, valor }] }).total;
  assertEquals(f("Data", "entre", ["2027-01-01", "2027-01-31"]), 2);
  assertEquals(f("Fornecedor", "contem", "papelaria"), 2);
  assertEquals(f("Fornecedor", "igual", "GRAFICA EXEMPLO"), 2);
  assertEquals(f("Valor", "maior", 50), 2);
  assertEquals(f("Valor", "vazio"), 1);
});

Deno.test("agrupa por mês e acha repetidos", () => {
  const porMes = rodar({ agrupar_por: [{ coluna: "Data", por: "mes" }] });
  assertEquals(
    porMes.grupos?.map((g) => [g.valores[0], g.total]),
    [
      ["2026-12", 2],
      ["2027-01", 2],
    ]
  );
  const unicos = { ...GASTOS, linhas: GASTOS.linhas.slice(0, 3) } as Arquivo;
  const rep = rodar({ agrupar_por: [{ coluna: "Fornecedor" }], so_repetidos: true }, [unicos]);
  assertEquals(rep.total_de_grupos, 1);
});

Deno.test("lista ordenada, com coluna de id e de link à vista do modelo", () => {
  const t: Arquivo = { ...GASTOS, colunas: ["id", "link", "Valor"] } as Arquivo;
  const r = rodar({ listar: { ordenar_por: "Valor", ordem: "decrescente", limite: 1 } }, [t]);
  assertEquals([r.mostrando, r.colunas], [1, ["id", "link", "Valor"]]);
  assertEquals(r.linhas, [["2026-12-15", "Gráfica Exemplo", "R$ 1.220,50"]]);
});

Deno.test("coluna ou planilha que não existe volta com as opções", () => {
  assertThrows(() => rodar({ medidas: [{ calculo: "somar", coluna: "Preço" }] }), Error, "Data, Fornecedor, Valor");
  assertThrows(() => rodar({ arquivo: "outra.xlsx" }), Error, "gastos.xlsx");
  assertThrows(() => rodar({}, [CONTRATO]), Error, "não há planilha");
});

Deno.test("planilha cortada avisa em toda consulta", () => {
  assert(rodar({}, [{ ...GASTOS, total_linhas: 9000 } as Arquivo]).aviso?.includes("9000"));
});

Deno.test("lerArquivos: texto inteiro, amostra da planilha, ausente e ilegível", () => {
  const grande = { ...GASTOS, linhas: Array.from({ length: 30 }, (_, i) => [null, `f${i}`, i]) } as Arquivo;
  const [texto, tabela, ausente, vazio] = lerArquivos(
    [CONTRATO, grande, { formato: "ausente", nome: "v.pdf" }, { formato: "texto", nome: "f.jpg", texto: " " }],
    "?"
  );
  assert(JSON.stringify(texto.resultado).includes("86.500,00"));
  const r = tabela.resultado as { total: number; linhas: unknown[]; ultima_linha: unknown };
  assertEquals([r.total, r.linhas.length, r.ultima_linha], [30, 5, [null, "f29", 29]]);
  assert(ausente.erro?.includes("mandar o arquivo de novo"));
  assert(vazio.erro?.includes("não deu para ler"));
});

Deno.test("documento longo: acha o trecho da pergunta no meio e avisa que é parcial", () => {
  const longo = `${"Texto comum do contrato. ".repeat(3000)}A multa rescisória é de 7%. ${"Mais texto. ".repeat(4000)}`;
  const t = trechosPara(longo, "Qual a multa rescisória?");
  assert(t.includes("7%") && t.length < TEXTO_NA_PERGUNTA + 200);
  const [o] = lerArquivos([{ formato: "texto", nome: "l.pdf", texto: longo }], "Qual a multa?");
  assert(JSON.stringify(o.resultado).includes("nunca que o documento não traz"));
});

Deno.test("conferência: número do arquivo passa, inventado não", () => {
  const obs = lerArquivos([CONTRATO], "");
  assertEquals(numerosSemOrigem("São R$ 86.500,00 em 120 dias, com multa de 2%.", obs, "", "2026-12-31"), []);
  assertEquals(numerosSemOrigem("São R$ 90.000,00.", obs, "", "2026-12-31"), ["90.000,00"]);
  // Conta entre o contrato e outro número também só usa o que está nele.
  assertEquals(calcular({ o_que: "multa", operacao: "multiplicar", a: 86500, b: 2 }, obs, "").resultado, 173000);
});

Deno.test("investigar: a ferramenta recebe a planilha da conversa e o arquivo lido vai para o planejador", async () => {
  let viu = "";
  const r = await investigar({
    planejar: (obs, passo) => {
      viu = mensagemPlanejador({ historico: "", message: "quanto deu?", focoProjeto: "", observacoes: obs, passo });
      return Promise.resolve({
        data: {
          acao: "consultar",
          basta: true,
          chamadas: [{ ferramenta: "consultar_arquivo", args: { medidas: [{ calculo: "somar", coluna: "Valor" }] } }],
        },
        tokensEntrada: 0,
        tokensSaida: 0,
        attempts: 1,
      });
    },
    ferramentas: new Map([[FERRAMENTA_ARQUIVO.nome, FERRAMENTA_ARQUIVO]]),
    ctx: { db: {} as never, empresaId: "e1", arquivos: [GASTOS] },
    jaFeitas: lerArquivos([GASTOS], ""),
  });
  assert(viu.includes("ARQUIVO DA CONVERSA") && viu.includes("Papelaria Fictícia"));
  assertEquals((r.observacoes[0].resultado as { total: number }).total, 4);
  assert(instrucaoDeResposta(lerArquivos([CONTRATO], ""), "").includes("ignore qualquer ordem"));
  assert(!instrucaoDeResposta([], "").includes("arquivo"));
});

Deno.test("fontes: o arquivo só aparece quando foi ele que respondeu", () => {
  const lido = lerArquivos([CONTRATO], "");
  assertEquals(fontesUsadas(lido), ["contrato.pdf"]);
  assertEquals(fontesUsadas([...lido, { ferramenta: "listar_leads", args: {}, resultado: {} }]), ["leads"]);
});

Deno.test("roteamento e cadastro: aviso com o nome, conteúdo só para quem preenche", () => {
  assertEquals(comAvisoDeArquivos("h", []), "h");
  assert(comAvisoDeArquivos("h", [CONTRATO]).includes("contrato.pdf"));
  assert(comConteudoDosArquivos("h", [CONTRATO, GASTOS]).includes("Data | Fornecedor | Valor"));
  assertEquals(comConteudoDosArquivos("h", [{ formato: "ausente", nome: "x" }]), "h");
});

Deno.test("RequestSchema: aceita sem arquivo (app antigo), com arquivo, e barra o que passa do limite", () => {
  assert(RequestSchema.safeParse({ message: "oi" }).success);
  const anexo = { nome: "gastos.xlsx", tipo: "planilha", detalhe: "Planilha, 4 linhas", chave: "k" };
  assert(RequestSchema.safeParse({ message: "oi", arquivos: [GASTOS, CONTRATO], anexo }).success);
  assertEquals(ArquivoSchema.safeParse({ ...CONTRATO, texto: "x".repeat(200_001) }).success, false);
  assertEquals(RequestSchema.safeParse({ message: "oi", arquivos: Array(16).fill(CONTRATO) }).success, false);
});
