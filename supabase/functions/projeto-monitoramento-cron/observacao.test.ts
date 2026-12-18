import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { observar } from "./observacao.ts";

const file = (id: string) => ({ id, name: "sensitive.doc", mimeType: "application/pdf", version: "1" });
const reply = (data: unknown) => new Response(JSON.stringify(data));
Deno.test("Drive segue paginação fixa e retorna apenas hashes", async () => {
  const calls: string[] = [];
  const result = await observar("drive", "fake", "folder", null, "salt", async (u) => {
    calls.push(String(u));
    return calls.length === 1
      ? reply({ files: [file("id1")], nextPageToken: "page2" })
      : reply({ files: [file("id2")] });
  });
  assertEquals(calls.length, 2);
  assertEquals(new URL(calls[1]).searchParams.get("pageToken"), "page2");
  assertEquals(result.estado, "ok");
  if (result.estado === "ok") {
    assertEquals(result.snapshot.length, 2);
    assertEquals(
      result.snapshot.every((x) => /^[0-9a-f]{64}$/.test(x.id) && /^[0-9a-f]{64}$/.test(x.fingerprint)),
      true
    );
  }
  assertEquals(JSON.stringify(result).includes("sensitive.doc"), false);
});
Deno.test("resposta incompleta e duplicada nunca produz snapshot", async () => {
  assertEquals(
    await observar("drive", "fake", "folder", null, "salt", async () =>
      reply({ files: [file("id")], incompleteSearch: true })
    ),
    { estado: "incompleto" }
  );
  assertEquals(
    await observar("drive", "fake", "folder", null, "salt", async () => reply({ files: [file("id"), file("id")] })),
    { estado: "incompleto" }
  );
});
Deno.test("Autodesk não envia token para outra origem", async () => {
  let calls = 0;
  const result = await observar("autodesk", "fake", "folder", "project", "salt", async () => {
    calls++;
    return reply({ data: [], links: { next: { href: "https://example.invalid/steal" } } });
  });
  assertEquals(result, { estado: "incompleto" });
  assertEquals(calls, 1);
});
Deno.test("limite de páginas rejeita snapshot parcial", async () => {
  let calls = 0;
  const result = await observar("drive", "fake", "folder", null, "salt", async () =>
    reply({ files: [], nextPageToken: String(++calls) })
  );
  assertEquals(calls, 5);
  assertEquals(result, { estado: "limite" });
});
