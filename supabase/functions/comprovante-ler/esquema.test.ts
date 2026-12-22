import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { conferir, promptDoSistema, SaidaSchema } from "./esquema.ts";

const HOJE = new Date("2026-12-22T12:00:00Z");
const ref = {
  categorias: [
    { id: "c1", nome: "Material" },
    { id: "c2", nome: "Aluguel" },
  ],
  fornecedores: [
    { id: "f1", nome: "Ferro & Cia", cnpj: "11.111.111/0001-11" },
    { id: "f2", nome: "Areial Bom Jesus", cnpj: null },
    { id: "f3", nome: "Areial Bom Jesus", cnpj: null },
  ],
};
const ler = (o: Record<string, unknown>) => conferir(SaidaSchema.parse({ eh_comprovante: true, ...o }), ref, HOJE);

Deno.test("cupom completo vira os campos do lançamento", () => {
  assertEquals(
    ler({
      valor: 780,
      data: "2026-12-20",
      descricao: " Cimento  e areia ",
      fornecedor_nome: "FERRO E CIA MATERIAIS LTDA",
      fornecedor_cnpj: "11111111000111",
      forma_pagamento: "PIX",
      pago: true,
      nota_fiscal: "88213",
      categoria: 1,
    }),
    {
      valor: 780,
      data: "2026-12-20",
      descricao: "Cimento e areia",
      fornecedor_id: "f1",
      fornecedor_nome: "Ferro & Cia",
      forma_pagamento: "PIX",
      pago: true,
      nota_fiscal: "88213",
      categoria_id: "c1",
    }
  );
});

Deno.test("fornecedor sem cadastro devolve o nome lido; nome repetido no cadastro não é escolhido", () => {
  const novo = ler({ fornecedor_nome: "Casa das Tintas" });
  assertEquals([novo.fornecedor_id, novo.fornecedor_nome], [null, "Casa das Tintas"]);
  assertEquals(ler({ fornecedor_nome: "areial bom jesus" }).fornecedor_id, null);
  assertEquals(ler({ fornecedor_nome: "ferro cia" }).fornecedor_id, "f1");
});

Deno.test("leitura impossível fica vazia em vez de virar número errado", () => {
  assertEquals(ler({ valor: -5 }).valor, null);
  assertEquals(ler({ valor: 0 }).valor, null);
  assertEquals(ler({ valor: "780" }).valor, null);
  assertEquals(ler({ data: "2026-02-30" }).data, null);
  assertEquals(ler({ data: "2012-12-20" }).data, null);
  assertEquals(ler({ data: "20/12/2026" }).data, null);
  assertEquals(ler({ categoria: 9 }).categoria_id, null);
  assertEquals(ler({ forma_pagamento: "Bitcoin" }).forma_pagamento, null);
  assertEquals(ler({}).pago, false);
});

Deno.test("o prompt lista as categorias por número", () => {
  assertStringIncludes(promptDoSistema(ref.categorias, "2026-12-22"), "2. Aluguel");
  assertStringIncludes(promptDoSistema([], "2026-12-22"), "(nenhuma)");
});
