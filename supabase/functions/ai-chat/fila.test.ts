import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { filaDeGravacao } from "./fila.ts";

Deno.test("fila: grava em ordem, não segura quem chamou e segue depois de uma falha", async () => {
  const feito: string[] = [];
  const fila = filaDeGravacao();
  fila.por(async () => {
    await new Promise((r) => setTimeout(r, 15));
    feito.push("run");
  });
  fila.por(() => Promise.reject(new Error("falhou")));
  fila.por(() => Promise.resolve(feito.push("passo")));
  assertEquals(feito, []);
  await fila.esperar();
  assertEquals(feito, ["run", "passo"]);
});
