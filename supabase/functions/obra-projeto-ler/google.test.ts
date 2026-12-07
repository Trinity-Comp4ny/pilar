import { assertEquals, assertRejects } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { executarJob } from "./google.ts";

async function conta() {
  const { privateKey } = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"]
  );
  const der = new Uint8Array(await crypto.subtle.exportKey("pkcs8", privateKey));
  const rotulo = "PRIVATE KEY";
  return {
    client_email: "leitor@exemplo.test",
    private_key: `-----BEGIN ${rotulo}-----\n${btoa(String.fromCharCode(...der))}\n-----END ${rotulo}-----\n`,
  };
}

Deno.test("troca o JWT por token e executa o job sem overrides", async () => {
  const chamadas: [string, RequestInit | undefined][] = [];
  const buscar = (url: string | URL | Request, init?: RequestInit) => {
    chamadas.push([String(url), init]);
    return Promise.resolve(Response.json({ access_token: "t" }));
  };
  await executarJob(await conta(), "projects/p/locations/l/jobs/j", buscar);
  assertEquals(chamadas[1][0], "https://run.googleapis.com/v2/projects/p/locations/l/jobs/j:run");
  assertEquals(chamadas[1][1]?.body, "{}");
});

Deno.test("recusa do Google vira erro", async () => {
  const buscar = () => Promise.resolve(new Response("", { status: 403 }));
  const c = await conta();
  await assertRejects(() => executarJob(c, "projects/p/locations/l/jobs/j", buscar), Error, "403");
});
