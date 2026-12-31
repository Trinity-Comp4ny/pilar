import { describe, expect, it } from "vitest";
import { contarLinhas, entenderPlanilha } from "./entenderPlanilha";

const ler = (titulos: string[], nome = "lista.xlsx", pedido = "") =>
  entenderPlanilha([titulos, ["x", "y"]], nome, pedido);

describe("entenderPlanilha", () => {
  it.each([
    [["Projeto", "Cliente", "Prazo"], ["projetos"]],
    [["Data", "Descrição", "Valor"], ["lancamentos"]],
    [["Projeto", "Vencimento", "Valor"], ["lancamentos"]],
    [["Nome", "CNPJ", "Categoria"], ["fornecedores"]],
    [["Cliente", "Telefone"], ["clientes"]],
    [
      ["Nome", "E-mail"],
      ["clientes", "fornecedores"],
    ],
    [["Coluna A", "Coluna B"], []],
  ])("%j: %j", (titulos, tipos) => expect(ler(titulos)).toEqual(tipos));

  it("o pedido manda no nome do arquivo, e o nome manda nas colunas", () => {
    expect(ler(["Nome", "CNPJ"], "clientes.csv")).toEqual(["clientes"]);
    expect(ler(["Nome", "CNPJ"], "clientes.csv", "cadastre estes fornecedores")).toEqual(["fornecedores"]);
  });

  it("acha os títulos abaixo do cabeçalho do banco e ignora linha vazia na conta", () => {
    const linhas = [["Conta 1234"], [], ["Data", "Histórico", "Valor"], ["01/12", "Tarifa", 12], ["", null]];
    expect(entenderPlanilha(linhas as never, "abc.xls", "")).toEqual(["lancamentos"]);
    expect(contarLinhas([["Nome"], ["Ana"], ["", null], ["Beto"]] as never)).toBe(2);
  });
});
