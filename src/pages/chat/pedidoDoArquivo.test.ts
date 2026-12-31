import { describe, expect, it } from "vitest";
import { ehPergunta, pedeParaUsarOArquivo } from "./pedidoDoArquivo";

describe("ehPergunta", () => {
  it.each([
    "Qual é a multa por atraso?",
    "quanto dá a soma",
    "resume esse contrato",
    "Tem algum fornecedor repetido?",
    "O prazo inclui feriados?",
    "Quem registra a ART?",
    "Cria um resumo desse contrato",
    "quais já estão cadastrados",
    "me diz o valor total e a data de entrega desse documento",
  ])("%s: o agente responde", (t) => expect(ehPergunta(t)).toBe(true));

  it.each([
    "",
    "O que dá para fazer com isso?",
    "importa essa planilha",
    "Pode cadastrar esses clientes?",
    "lança essa despesa",
    "anexa na despesa do aluguel",
    "é o extrato do banco",
    "almoço com o cliente",
  ])("%s: a tela mostra o que dá para fazer", (t) => expect(ehPergunta(t)).toBe(false));
});

it("pedeParaUsarOArquivo: só importar e anexar", () => {
  expect(pedeParaUsarOArquivo("Agora importa")).toBe(true);
  expect(pedeParaUsarOArquivo("anexe à despesa do aluguel")).toBe(true);
  expect(pedeParaUsarOArquivo("quantos foram importados?")).toBe(false);
});
