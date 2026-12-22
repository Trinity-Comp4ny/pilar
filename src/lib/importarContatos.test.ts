import { describe, expect, it } from "vitest";
import { lerCsv } from "@/lib/planilha";
import { LIMITE_LINHAS, MODELO_CONTATOS, planejarContatos } from "./importarContatos";

describe("planejarContatos", () => {
  it("entra o novo e fica de fora o que já existe, por documento ou por nome", () => {
    const p = planejarContatos(
      [
        ["Meus fornecedores"],
        ["Razão Social", "CNPJ", "Celular", "E-mail", "Categoria"],
        ["Madeireira Sul", 11222333000181, "(11) 98888-7777", "a@sul.com", "Madeira, Portas; Madeira"],
        ["Outro nome", "11.444.777/0001-61", "", "", ""],
        ["VIDRAÇARIA  norte".replace("  ", " "), "", "", "", ""],
        ["Madeireira Sul", "", "", "", ""],
        ["", "", "", "", ""],
      ],
      [
        { nome: "Já cadastrado", documento: "11444777000161" },
        { nome: "Vidraçaria Norte", documento: null },
      ],
      "fornecedores"
    );
    expect(p.novos).toEqual([
      {
        nome: "Madeireira Sul",
        documento: "11222333000181",
        telefone: "11988887777",
        email: "a@sul.com",
        endereco: null,
        categorias: ["Madeira", "Portas"],
      },
    ]);
    expect(p.repetidos).toEqual(["Outro nome", "VIDRAÇARIA norte", "Madeireira Sul"]);
  });

  it("documento e e-mail errados não barram a linha, e a linha sem nome não entra", () => {
    const p = planejarContatos(
      [
        ["Nome", "CPF/CNPJ", "Email"],
        ["Ana", "123.456.789-00", "ana@"],
        ["", "529.982.247-25", ""],
        ["Beto", 52998224725, "beto@x.com"],
      ],
      [],
      "clientes"
    );
    expect(p.novos.map((n) => [n.nome, n.documento, n.email])).toEqual([
      ["Ana", null, null],
      ["Beto", "52998224725", "beto@x.com"],
    ]);
    expect(p.avisos).toEqual([
      "Linha 2: documento de Ana não confere, entra sem ele.",
      "Linha 2: e-mail de Ana não confere, entra sem ele.",
      "Linha 3: sem nome, não entra.",
    ]);
  });

  it("devolve o zero da frente que o Excel tira do CPF", () => {
    const p = planejarContatos(
      [
        ["Nome", "CPF"],
        ["Caio", 1234567890],
      ],
      [],
      "clientes"
    );
    expect(p.novos[0].documento).toBe("01234567890");
  });

  it("explica planilha sem coluna de nome e planilha grande demais", () => {
    expect(planejarContatos([["a", "b"]], [], "clientes").erro).toMatch('coluna "Nome"');
    const muitas = Array.from({ length: LIMITE_LINHAS + 1 }, (_, i) => [`Cliente ${i}`]);
    expect(planejarContatos([["Nome"], ...muitas], [], "clientes").erro).toMatch("divida a planilha");
  });

  it("o modelo que a tela oferece é lido inteiro", () => {
    for (const tipo of ["clientes", "fornecedores"] as const) {
      const p = planejarContatos(lerCsv(MODELO_CONTATOS[tipo]), [], tipo);
      expect(p.avisos).toEqual([]);
      expect(p.novos).toHaveLength(1);
    }
  });
});
