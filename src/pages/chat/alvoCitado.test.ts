import { describe, expect, it } from "vitest";
import { alvoCitado } from "./AcaoCard";

const c = (id: string, nome: string, contexto: string) => ({ id, nome, contexto, label: `${nome} · ${contexto}` });
const lista = [c("1", "Instalações Elétricas", "Edifício Horizonte"), c("2", "Estrutural", "Edifício Horizonte")];

describe("alvoCitado", () => {
  it("pré-seleciona a disciplina citada, sem depender de acento", () => {
    expect(alvoCitado("instalacoes eletricas foi concluída", lista)).toBe("1");
  });

  it("deixa vazio com homônimo em dois projetos e desempata pelo nome do projeto", () => {
    const comHomonimo = [...lista, c("3", "Instalações Elétricas", "Casa Verde")];
    expect(alvoCitado("instalações elétricas foi concluída", comHomonimo)).toBe("");
    expect(alvoCitado("instalações elétricas da Casa Verde foi concluída", comHomonimo)).toBe("3");
  });

  it("deixa vazio quando nada é citado", () => {
    expect(alvoCitado("concluímos", lista)).toBe("");
  });
});
