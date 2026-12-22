import { describe, expect, it } from "vitest";
import { linksDeContato } from "./contatoDoLead";

describe("linksDeContato", () => {
  it("celular liga e abre o WhatsApp, com ou sem o 55", () => {
    const esperado = { ligar: "tel:+5511988887777", whatsapp: "https://wa.me/5511988887777", email: undefined };
    expect(linksDeContato("(11) 98888-7777", null)).toEqual(esperado);
    expect(linksDeContato("+55 11 98888-7777", " ")).toEqual(esperado);
  });

  it("telefone fixo só liga; com fixo e celular, o WhatsApp usa o celular", () => {
    expect(linksDeContato("(11) 3333-0000", null).whatsapp).toBeUndefined();
    expect(linksDeContato("(11) 3333-0000 / (11) 98888-7777", null)).toMatchObject({
      ligar: "tel:+551133330000",
      whatsapp: "https://wa.me/5511988887777",
    });
  });

  it("texto que não é telefone não vira link", () => {
    expect(linksDeContato("falar com a Ana", "ana@x.com")).toEqual({
      ligar: undefined,
      whatsapp: undefined,
      email: "mailto:ana@x.com",
    });
  });
});
