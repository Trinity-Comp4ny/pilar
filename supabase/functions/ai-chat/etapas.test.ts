import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { fontesUsadas, quemAssumiu, textoDaConsulta } from "./etapas.ts";
import { tituloDaConversa } from "./titulo.ts";

Deno.test("título: tira a saudação, corta em palavra inteira e nunca fica vazio", () => {
  assertEquals(
    tituloDaConversa("Oi, bom dia! quais recebimentos estão atrasados?"),
    "Quais recebimentos estão atrasados"
  );
  assertEquals(tituloDaConversa("oi"), "Oi");
  assertEquals(tituloDaConversa("poderia haver chuva na obra"), "Poderia haver chuva na obra");
  const longo = tituloDaConversa(
    "Quero saber quais projetos do escritório estão atrasados e quem é o responsável de cada um"
  );
  assertEquals(longo, "Saber quais projetos do escritório estão…");
});

Deno.test("etapas: nome do agente e das fontes como a pessoa chama", () => {
  assertEquals(quemAssumiu("projetos"), "Projetos assumiu");
  assertEquals(quemAssumiu("geral"), "Buscando a resposta");
  assertEquals(
    textoDaConsulta([
      { ferramenta: "consultar_dados", args: { fonte: "projetos" } },
      { ferramenta: "listar_leads", args: {} },
    ]),
    "Consultando projetos e leads"
  );
  assertEquals(textoDaConsulta([{ ferramenta: "calcular", args: {} }]), "Fazendo a conta");
  assertEquals(textoDaConsulta([{ ferramenta: "consultar_dados", args: { fonte: "inexistente" } }]), null);
});

Deno.test("fontes: consulta com erro não conta e não repete", () => {
  assertEquals(
    fontesUsadas([
      { ferramenta: "listar_recebimentos", args: {}, resultado: {} },
      { ferramenta: "listar_recebimentos", args: { dias: 7 }, resultado: {} },
      { ferramenta: "listar_leads", args: {}, erro: "falhou" },
    ]),
    ["recebimentos"]
  );
});
