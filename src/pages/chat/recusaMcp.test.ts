import { describe, expect, it } from "vitest";
import { recusaMcp } from "./recusaMcp";

describe("recusaMcp", () => {
  it.each([
    ["O registro mudou depois do pedido", /pode já ter sido baixado/],
    ["Permissão do aplicativo não está ativa", /desligada ou mudou/],
    ["Solicitação encerrada", /já foi respondido/],
    ["Solicitação não está aguardando revisão", /já foi respondido/],
    ["Lead indisponível", /não está mais disponível/],
  ])("explains %s", (bruto, esperado) => {
    expect(recusaMcp({ message: bruto })).toEqual({ motivo: expect.stringMatching(esperado), definitiva: true });
  });

  it("never leaks an unknown database message and allows a retry", () => {
    const recusa = recusaMcp({ message: 'relation "x" does not exist' });
    expect(recusa).toEqual({ motivo: expect.stringMatching(/Nada foi alterado/), definitiva: false });
  });
});
