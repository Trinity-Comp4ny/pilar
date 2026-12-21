import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { clientIp } from "./client-ip.ts";

const req = (h: Record<string, string>) => new Request("https://x.test/", { headers: h });

Deno.test("cf-connecting-ip vence X-Forwarded-For forjado", () => {
  assertEquals(
    clientIp(req({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "10.99.1.2, 203.0.113.7" })),
    "203.0.113.7"
  );
});
Deno.test("sem cf-connecting-ip, mantém x-real-ip e depois o primeiro hop", () => {
  assertEquals(clientIp(req({ "x-real-ip": "198.51.100.1", "x-forwarded-for": "1.1.1.1" })), "198.51.100.1");
  assertEquals(clientIp(req({ "x-forwarded-for": "1.1.1.1, 2.2.2.2" })), "1.1.1.1");
});
Deno.test("sem nenhum header devolve null", () => {
  assertEquals(clientIp(req({})), null);
});
