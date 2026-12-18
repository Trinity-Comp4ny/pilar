import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { compararArquivos, evidenciaAutodesk, evidenciaDrive, type EvidenciaArquivo } from "./projeto-monitoramento.ts";

const arquivo = (id: string, versao = "1"): EvidenciaArquivo => ({ id, nome: id, versao, modificado_em: "2026-12-17T00:00:00.000Z" });
const leitura = (...arquivos: EvidenciaArquivo[]) => ({ completa: true, arquivos });
Deno.test("Drive e Autodesk normalizam metadados sem interpretar conclusão", () => {
  assertEquals(evidenciaDrive({ id: "a", name: "a", mimeType: "application/pdf", version: "1", modifiedTime: "2026-12-17T00:00:00Z" }), arquivo("a"));
  assertEquals(evidenciaAutodesk({ id: "a", type: "items", attributes: { displayName: "a", lastModifiedTime: "2026-12-17T00:00:00Z" }, relationships: { tip: { data: { id: "1" } } } }), arquivo("a"));
  assertEquals(evidenciaDrive({ id: "a", name: "a", mimeType: "application/vnd.google-apps.shortcut" }), null);
  assertEquals(evidenciaAutodesk({ id: "a", type: "folders" }), null);
});
Deno.test("primeira leitura e replay não geram alertas", () => {
  const base = compararArquivos(null, leitura(arquivo("a")));
  assertEquals(base.mudancas, []);
  assertEquals(compararArquivos(base.baseline, leitura(arquivo("a"))).mudancas, []);
});
Deno.test("mudanças identificadas por id e versão, sem duplicar após replay", () => {
  const r = compararArquivos(leitura(arquivo("a")), leitura(arquivo("a", "2"), arquivo("b")));
  assertEquals(r.mudancas.map(m => [m.tipo, m.arquivo.id]), [["modificado", "a"], ["novo", "b"]]);
  assertEquals(compararArquivos(r.baseline, leitura(arquivo("a", "2"), arquivo("b"))).mudancas, []);
});
Deno.test("falha, duplicata e desaparecimento não simulam exclusão ou nova entrega", () => {
  const base = leitura(arquivo("a"));
  assertEquals(compararArquivos(base, { completa: false, arquivos: [] }), { mudancas: [], baseline: base });
  assertEquals(compararArquivos(base, leitura(arquivo("a"), arquivo("a"))), { mudancas: [], baseline: base });
  const desapareceu = compararArquivos(base, leitura());
  assertEquals(desapareceu.mudancas, []);
  assertEquals(compararArquivos(desapareceu.baseline, base).mudancas, []);
});
