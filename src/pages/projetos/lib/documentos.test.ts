import { describe, expect, it } from "vitest";
import { abaDoEndereco } from "./abasDoProjeto";
import { clienteVe, origem, pedeAtencao, proximaRevisao, RECORTES_DOCUMENTOS, type Documento } from "./documentos";

const doc = (versoes: [string, string][], p: Partial<Documento> = {}) =>
  ({
    disciplina_id: "d1",
    para_cliente: true,
    documento_versoes: versoes.map(([revisao, situacao]) => ({ revisao, situacao })),
    ...p,
  }) as Documento;

describe("documentos com versões", () => {
  it("o cliente vê só a liberada, e só do que foi publicado", () => {
    const d = doc([
      ["R02", "em_revisao"],
      ["R01", "liberada"],
    ]);
    expect(clienteVe(d)).toBe("R01");
    expect(clienteVe({ ...d, para_cliente: false })).toBe("Não");
    expect(clienteVe(doc([["R00", "rascunho"]]))).toBe("Nada liberado ainda");
  });

  it("pede atenção sem disciplina, sem versão ou com a última reprovada", () => {
    expect(pedeAtencao(doc([["R00", "rascunho"]]))).toBe(false);
    expect(pedeAtencao(doc([["R00", "rascunho"]], { disciplina_id: null }))).toBe(true);
    expect(pedeAtencao(doc([]))).toBe(true);
    expect(pedeAtencao(doc([["R00", "reprovada"]]))).toBe(true);
    expect(RECORTES_DOCUMENTOS.filter((r) => r.vale(doc([["R01", "em_revisao"]]))).map((r) => r.value)).toEqual([
      "todos",
      "revisao",
    ]);
  });

  it("sugere a próxima revisão no mesmo formato", () => {
    expect(proximaRevisao()).toBe("R00");
    expect(proximaRevisao(doc([["R09", "liberada"]]))).toBe("R10");
    expect(proximaRevisao(doc([["3", "liberada"]]))).toBe("4");
    expect(proximaRevisao(doc([["Final", "liberada"]]))).toBe("");
  });

  it("nomeia a origem pelo endereço, sem confundir domínio parecido", () => {
    expect(origem("https://drive.google.com/x")).toBe("Google Drive");
    expect(origem("https://empresa.sharepoint.com/x")).toBe("OneDrive");
    expect(origem("https://www.arquivos.com.br/x")).toBe("arquivos.com.br");
    expect(origem("https://fakegoogle.com/x")).toBe("fakegoogle.com");
    expect(origem("x")).toBe("Link");
  });
});

describe("abas do projeto", () => {
  it("resolve endereços atuais e antigos, e só abre o Drive para quem tem", () => {
    expect(abaDoEndereco("#documentos", false)).toBe("documentos");
    expect(abaDoEndereco("#cronograma", false)).toBe("cronograma");
    expect(abaDoEndereco("#solicitacoes", false)).toBe("cliente");
    expect(abaDoEndereco("#historico", false)).toBe("atividade");
    expect(abaDoEndereco("#pagamentos", false)).toBe("financeiro");
    expect(abaDoEndereco("#arquivos", false)).toBe("visao-geral");
    expect(abaDoEndereco("#arquivos", true)).toBe("documentos");
    expect(abaDoEndereco("#nao-existe", true)).toBe("visao-geral");
  });
});
