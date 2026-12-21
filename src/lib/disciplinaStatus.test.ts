import { describe, expect, it } from "vitest";
import { rotuloStatusDisciplina } from "./disciplinaStatus";
import { disciplinaStatusOptions } from "@/types/projetos";

describe("rotuloStatusDisciplina", () => {
  it("mostra os mesmos nomes da tela de fluxo para cada opção gravada", () => {
    expect(disciplinaStatusOptions.map(rotuloStatusDisciplina)).toEqual([
      "Aguardando",
      "Em andamento",
      "Concluída",
      "Pendente",
      "Pausada",
    ]);
  });

  it("entende as grafias antigas e o vazio", () => {
    expect(rotuloStatusDisciplina("em_andamento")).toBe("Em andamento");
    expect(rotuloStatusDisciplina("concluida")).toBe("Concluída");
    expect(rotuloStatusDisciplina("nao_iniciado")).toBe("Aguardando");
    expect(rotuloStatusDisciplina(null)).toBe("Aguardando");
  });

  it("deixa passar um valor que não conhece", () => {
    expect(rotuloStatusDisciplina("Em revisão externa")).toBe("Em revisão externa");
  });
});
