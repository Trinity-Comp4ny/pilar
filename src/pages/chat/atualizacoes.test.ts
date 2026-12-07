import { describe, expect, it } from "vitest";
import { sugerirAlvo } from "./atualizacoes";

const r = (id: string, nome: string, projeto: string) => ({ id, nome, projeto, atual: {} });
const lista = [r("1", "Instalações Elétricas", "Edifício Horizonte"), r("2", "Estrutural", "Edifício Horizonte")];

describe("sugerirAlvo", () => {
  it("acha por nome ou parte dele, sem depender de acento", () => {
    expect(sugerirAlvo(lista, "instalacoes eletricas", "")).toBe("1");
    expect(sugerirAlvo(lista, "elétricas", "")).toBe("1");
  });

  it("com homônimo fica vazio e desempata pelo projeto", () => {
    const dois = [...lista, r("3", "Instalações Elétricas", "Casa Verde")];
    expect(sugerirAlvo(dois, "Instalações Elétricas", "")).toBe("");
    expect(sugerirAlvo(dois, "Instalações Elétricas", "Casa Verde")).toBe("3");
  });

  it("sem nome fica vazio", () => {
    expect(sugerirAlvo(lista, "", "")).toBe("");
  });
});
