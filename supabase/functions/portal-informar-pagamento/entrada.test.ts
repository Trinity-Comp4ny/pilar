import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { conferirComprovante, lerEntrada, MAX_BYTES } from "./entrada.ts";

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0, 0, 0, 0]);
const arquivo = (extra: Partial<{ name: string; type: string; size: number }> = {}) => ({
  name: "comprovante pix.pdf",
  type: "application/pdf",
  size: PDF.length,
  ...extra,
});

function form(campos: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}
const VALIDO = {
  session_token: "tok",
  receita_id: "aaaaaaaa-0000-4000-8000-000000000001",
  data_pagamento: "2026-12-20",
};

Deno.test("aceita o formulário completo, com observação opcional", () => {
  assertEquals(lerEntrada(form(VALIDO)).ok, true);
  assertEquals(lerEntrada(form({ ...VALIDO, observacao: "Pago em duas vezes" })).ok, true);
});

Deno.test("recusa sem sessão, parcela inválida, data inexistente e observação longa", () => {
  const { session_token: _t, ...semSessao } = VALIDO;
  assertEquals(lerEntrada(form(semSessao)), { ok: false, error: "session_token obrigatório" });
  assertEquals(lerEntrada(form({ ...VALIDO, receita_id: "1" })), { ok: false, error: "Parcela inválida" });
  for (const data of ["20/12/2026", "2026-02-31", ""]) {
    assertEquals(lerEntrada(form({ ...VALIDO, data_pagamento: data })), {
      ok: false,
      error: "Informe a data do pagamento",
    });
  }
  assertEquals(lerEntrada(form({ ...VALIDO, observacao: "a".repeat(501) })).ok, false);
  assertEquals(lerEntrada(null).ok, false);
});

Deno.test("comprovante: PDF ou imagem de verdade, até 10 MB", () => {
  assertEquals(conferirComprovante(arquivo(), PDF), { ok: true, extensao: "pdf", nome: "comprovante_pix.pdf" });
  assertEquals(conferirComprovante(arquivo({ size: 0 }), PDF).ok, false);
  const grande = conferirComprovante(arquivo({ size: MAX_BYTES + 1 }), PDF);
  assertEquals(grande.ok === false && grande.status, 413);
});

Deno.test("comprovante: recusa tipo fora da lista e conteúdo que não bate com o tipo", () => {
  assertEquals(conferirComprovante(arquivo({ type: "text/html" }), PDF).ok, false);
  assertEquals(conferirComprovante(arquivo({ type: "image/png" }), PDF).ok, false);
  assertEquals(conferirComprovante(arquivo(), new Uint8Array([0x4d, 0x5a, 0, 0])).ok, false);
});
