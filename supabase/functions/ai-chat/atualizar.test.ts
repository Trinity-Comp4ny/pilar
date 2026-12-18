import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { validarProposta } from "./atualizar.ts";

Deno.test("validarProposta: aceita o que está na lista", () => {
  const p = validarProposta({ suportado: true, entidade: "disciplina", campo: "status", valor: "Concluído" });
  assertEquals(p?.valor, "Concluído");
});

Deno.test("validarProposta: campo fora da lista é recusado e valor inválido fica a escolher", () => {
  assertEquals(validarProposta({ suportado: true, entidade: "projeto", campo: "valor_contrato", valor: "1" }), null);
  const p = validarProposta({ suportado: true, entidade: "tarefa", campo: "prazo", valor: "sexta" });
  assertEquals(p?.valor, null);
});

Deno.test("status de projeto: os quatro estados ativos são aceitos; estados terminais não são propostos", () => {
  for (const valor of ["Planejamento", "Em andamento", "Execução", "Revisão"]) {
    assertEquals(validarProposta({ suportado: true, entidade: "projeto", campo: "status", valor })?.valor, valor);
  }
  for (const valor of ["Concluído", "Pausado", "Cancelado", "inexistente"]) {
    assertEquals(validarProposta({ suportado: true, entidade: "projeto", campo: "status", valor })?.valor, null);
  }
});
