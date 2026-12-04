// Roda com: deno test --no-check supabase/functions/notificacoes-push
import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { caminhoInterno, conteudoDoAviso, idsValidos } from "./conteudo.ts";

const base = {
  id: "11111111-1111-1111-1111-111111111111",
  destinatario_id: "u",
  empresa_id: "e",
  categoria: "obra",
  severidade: "high",
  titulo: "Orçamento excedido",
  mensagem: "Obra Residencial  Vila\nNova passou de 100%",
  link: "/obras/42",
};

Deno.test("conteúdo leva título, corpo limpo, caminho e tag", () => {
  assertEquals(conteudoDoAviso(base), {
    id: base.id,
    titulo: "Orçamento excedido",
    corpo: "Obra Residencial Vila Nova passou de 100%",
    url: "/obras/42",
    tag: base.id,
  });
});

Deno.test("texto longo é cortado com reticências", () => {
  const c = conteudoDoAviso({ ...base, titulo: "a".repeat(300), mensagem: "b".repeat(500) });
  assertEquals(c.titulo.length, 120);
  assertEquals(c.titulo.endsWith("…"), true);
  assertEquals(c.corpo.length, 240);
});

Deno.test("link externo, protocolo relativo ou vazio vai para o Início", () => {
  assertEquals(caminhoInterno("https://malicioso.com"), "/inicio");
  assertEquals(caminhoInterno("//malicioso.com"), "/inicio");
  assertEquals(caminhoInterno("/\\malicioso.com"), "/inicio");
  assertEquals(caminhoInterno(null), "/inicio");
  assertEquals(caminhoInterno("/projetos/1?aba=escopos"), "/projetos/1?aba=escopos");
});

Deno.test("ids: só lista de uuids, sem repetição, até 500", () => {
  assertEquals(idsValidos([base.id, base.id]), [base.id]);
  assertEquals(idsValidos([]), null);
  assertEquals(idsValidos("x"), null);
  assertEquals(idsValidos(["não-uuid"]), null);
  assertEquals(idsValidos(Array.from({ length: 501 }, () => base.id)), null);
});
