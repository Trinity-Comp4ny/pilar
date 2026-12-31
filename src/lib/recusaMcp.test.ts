import { describe, expect, it } from "vitest";
import { motivoRecusaMcp } from "./recusaMcp";

describe("motivoRecusaMcp", () => {
  it.each([
    ["O registro mudou depois do pedido", /pode já ter sido baixado/],
    ["Permissão do aplicativo não está ativa", /desligada ou mudou/],
    ["Solicitação encerrada", /já foi respondido/],
    ["Solicitação não está aguardando revisão", /já foi respondido/],
    ["Lead indisponível", /não está mais disponível/],
  ])("explains %s", (bruto, esperado) => {
    expect(motivoRecusaMcp({ message: bruto })).toMatch(esperado);
  });

  it("never leaks an unknown database message", () => {
    expect(motivoRecusaMcp({ message: 'relation "x" does not exist' })).toMatch(/Nada foi alterado/);
  });
});
