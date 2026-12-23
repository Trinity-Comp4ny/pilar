import { expect, it } from "vitest";
import { contarAmbientes, textoDaContagem } from "./ambientesNaFicha";

const lista = (...nomes: string[]) => nomes.map((nome) => ({ nome, area: 10, arquivo: null, folha: null }));

it("conta pelo começo do nome, e toda suíte é também um quarto", () => {
  const c = contarAmbientes(
    lista(
      "SUÍTE MASTER",
      "Quarto 1",
      "DORMITÓRIO 2",
      "Banho Suíte",
      "WC Social",
      "Closet suíte",
      "Lavabo",
      "Lavanderia"
    )
  );
  expect(c).toEqual({ quartos: 3, suites: 1, banheiros: 2, lavabo: 1 });
  expect(textoDaContagem(c)).toBe("3 quartos, 1 suíte, 2 banheiros, 1 lavabo");
});

it("quarto escrito como suíte não conta duas vezes", () => {
  expect(contarAmbientes(lista("Quarto casal (suíte)", "Quarto"))).toEqual({ quartos: 2, suites: 1 });
});

it("soma a área das piscinas e reconhece a área gourmet", () => {
  const c = contarAmbientes(lista("Piscina", "Piscina infantil", "Varanda gourmet"));
  expect(c).toEqual({ piscina: 20, gourmet: true });
  expect(textoDaContagem(c)).toBe("piscina, área gourmet");
});

it("nada reconhecido não mexe na ficha", () => {
  expect(contarAmbientes(lista("Recepção", "Consultório 1"))).toEqual({});
  expect(textoDaContagem({})).toBeNull();
});
