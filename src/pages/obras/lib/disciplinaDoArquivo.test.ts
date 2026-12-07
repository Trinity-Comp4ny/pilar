import { describe, expect, it } from "vitest";
import { disciplinaDoArquivo } from "./disciplinaDoArquivo";

describe("disciplinaDoArquivo", () => {
  it.each([
    ["346-004-ELE-IMP.dwg", "elétrica"],
    ["Casa_Hidráulico.dwg", "hidráulica"],
    ["308-ESMET-EX-005.dwg", "metálica"],
    ["191-EST1-forma.dwg", "estrutura"],
    ["projeto_ARQ_executivo.ifc", "arquitetura"],
    ["TQS_VANIA SUPERIOR.dwg", null],
    ["Telefone.dwg", null],
  ])("%s", (nome, esperado) => expect(disciplinaDoArquivo(nome)).toBe(esperado));
});
