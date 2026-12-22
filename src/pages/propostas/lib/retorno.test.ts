import { describe, expect, it } from "vitest";
import { fraseDoRetorno, nomeDoCanal, rascunhoDaMensagem, telefoneWhatsApp } from "./retorno";

const HOJE = "2026-12-14";
const r = (extra: object = {}) => ({
  proposta_id: "p1",
  enviada_em: "2026-12-09T12:00:00Z",
  contatos: 0,
  respondida_em: null,
  retorno_em: "2026-12-14",
  ...extra,
});

describe("retorno da proposta", () => {
  it("diz qual retorno é e quando", () => {
    expect(fraseDoRetorno(r(), HOJE)).toBe("Primeiro retorno sugerido para hoje.");
    expect(fraseDoRetorno(r({ contatos: 1, retorno_em: "2026-12-18" }), HOJE)).toBe(
      "Segundo retorno sugerido para 18/12/2026."
    );
    expect(fraseDoRetorno(r({ retorno_em: "2026-12-10" }), HOJE)).toMatch(/para 10\/12\/2026/);
  });

  it("explica por que não há mais retorno", () => {
    expect(fraseDoRetorno(r({ respondida_em: "2026-12-13", retorno_em: null }), HOJE)).toMatch(/respondeu/);
    expect(fraseDoRetorno(r({ enviada_em: null, retorno_em: null }), HOJE)).toMatch(/não tem data de envio/);
    expect(fraseDoRetorno(r({ contatos: 2, retorno_em: null }), HOJE)).toMatch(/Dois contatos/);
  });

  it("o rascunho só usa o que está cadastrado e muda na segunda vez", () => {
    const base = { nome: "Ana Lima", titulo: "Retrofit", enviadaEm: "2026-12-09", validade: "2026-12-30", contatos: 0 };
    const um = rascunhoDaMensagem(base);
    expect(um).toContain("Olá, Ana. Tudo bem?");
    expect(um).toContain("em 09/12/2026");
    expect(um).toContain("vale até 30/12/2026");
    const seco = rascunhoDaMensagem({ ...base, nome: null, enviadaEm: null, validade: null });
    expect(seco).toContain("Olá. Tudo bem?");
    expect(seco).not.toMatch(/ em \d|vale até|null|undefined/);
    expect(rascunhoDaMensagem({ ...base, contatos: 1 })).toContain("Volto a falar");
  });

  it("só abre o WhatsApp com número completo", () => {
    expect(telefoneWhatsApp("(14) 99999-8888")).toBe("5514999998888");
    expect(telefoneWhatsApp("+55 14 3333-4444")).toBe("551433334444");
    expect(telefoneWhatsApp("99999-8888")).toBeNull();
    expect(telefoneWhatsApp(null)).toBeNull();
    expect(nomeDoCanal("email")).toBe("E-mail");
    expect(nomeDoCanal("fax")).toBe("Outro");
  });
});
