import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { extrairJwtBearer } from "./cors.ts";

function request(header?: string): Request {
  return new Request("https://example.invalid/", {
    headers: header ? { Authorization: header } : {},
  });
}

Deno.test("Bearer parser accepts a valid token without decoding or logging it", () => {
  assertEquals(extrairJwtBearer(request("Bearer header.payload.signature")), "header.payload.signature");
  assertEquals(extrairJwtBearer(request("bearer header.payload.signature")), "header.payload.signature");
});

Deno.test("Bearer parser rejects missing, empty or malformed credentials", () => {
  assertEquals(extrairJwtBearer(request()), null);
  assertEquals(extrairJwtBearer(request("Basic abc")), null);
  assertEquals(extrairJwtBearer(request("Bearer ")), null);
  assertEquals(extrairJwtBearer(request("Bearer abc def")), null);
  assertEquals(extrairJwtBearer(request("Bearer")), null);
});
