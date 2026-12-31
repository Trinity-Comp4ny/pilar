import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { ordemOtimista } from "./ordemOtimista";

const colunas = [
  { id: "a", ordem: 0 },
  { id: "b", ordem: 1 },
];
const troca = [
  { id: "a", ordem: 1 },
  { id: "b", ordem: 0 },
];

describe("ordemOtimista", () => {
  it("mostra a ordem nova na hora e desfaz se a gravação falhar", async () => {
    const qc = new QueryClient();
    qc.setQueryData(["colunas"], colunas);
    const opcoes = ordemOtimista(qc, ["colunas"]);

    const contexto = await opcoes.onMutate(troca);
    expect(qc.getQueryData<typeof colunas>(["colunas"])?.map((c) => c.id)).toEqual(["b", "a"]);

    opcoes.onError(new Error("x"), troca, contexto);
    expect(qc.getQueryData(["colunas"])).toEqual(colunas);
    await opcoes.onSettled();
  });
});
