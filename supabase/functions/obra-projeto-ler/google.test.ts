import { assertEquals, assertRejects } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { executarJob } from "./google.ts";

Deno.test("troca o login por token e executa o job sem overrides", async () => {
  const chamadas: [string, RequestInit | undefined][] = [];
  const buscar = (url: string | URL | Request, init?: RequestInit) => {
    chamadas.push([String(url), init]);
    return Promise.resolve(Response.json({ access_token: "t" }));
  };
  await executarJob("login", "projects/1/provedor", "projects/p/jobs/j", buscar);
  assertEquals(JSON.parse(String(chamadas[0][1]?.body)).subjectToken, "login");
  assertEquals(chamadas[1][0], "https://run.googleapis.com/v2/projects/p/jobs/j:run");
  assertEquals(chamadas[1][1]?.body, "{}");
});

Deno.test("recusa do Google vira erro", async () => {
  const buscar = () => Promise.resolve(new Response("", { status: 403 }));
  await assertRejects(() => executarJob("login", "p", "j", buscar), Error, "403");
});
