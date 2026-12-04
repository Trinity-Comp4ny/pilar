import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { segment } from "./segment.ts";

Deno.test("codifica IDs do Autodesk em segmentos de URL", () => {
  assertEquals(segment("urn:adsk.wipprod:fs.folder:co.exemplo"), "urn%3Aadsk.wipprod%3Afs.folder%3Aco.exemplo");
});

Deno.test("rejeita IDs vazios e valores que alteram a rota da Autodesk", () => {
  for (const id of [undefined, "", ".", "..", "a/b", "a\\b", "a?b", "a#b", "x".repeat(1025)]) {
    assertThrows(() => segment(id));
  }
});
