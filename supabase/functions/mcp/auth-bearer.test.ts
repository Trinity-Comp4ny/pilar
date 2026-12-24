import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { lerBearer, verificarUsuarioOAuth } from "./auth-bearer.ts";

Deno.test("stateless OAuth verifies the supplied JWT, never a nonexistent cached session", async () => {
  let recebido: string | undefined;
  const db = {
    auth: {
      getUser(token?: string) {
        recebido = token;
        return Promise.resolve({ data: { user: { id: "test-only" } }, error: null });
      },
    },
  } as unknown as SupabaseClient;
  const jwt = "test-only-header.test-only-payload.test-only-signature";
  const result = await verificarUsuarioOAuth(db, jwt);
  assertEquals(recebido, jwt);
  assertEquals(result.data.user?.id, "test-only");
});

Deno.test("revoked or invalid JWT returns Auth error without bypass fallback", async () => {
  const erro = new Error("Auth token rejected");
  const db = {
    auth: {
      getUser(_jwt: string) {
        return Promise.resolve({ data: { user: null }, error: erro });
      },
    },
  } as unknown as SupabaseClient;
  const r = await verificarUsuarioOAuth(db, "invalid-example");
  assertEquals(r.data.user, null);
  assertEquals(r.error, erro);
});

// Um rebase já desfez a ligação sem nenhum teste cair: a função continuava correta, só ninguém a chamava.
Deno.test("the MCP handler authenticates through verificarUsuarioOAuth", async () => {
  const fonte = await Deno.readTextFile(new URL("./index.ts", import.meta.url));
  assertEquals(fonte.includes("await verificarUsuarioOAuth(comoUsuario, jwt)"), true);
  assertEquals(fonte.includes('lerBearer(req.headers.get("Authorization"))'), true);
  assertEquals(/auth\.getUser\(\s*\)/.test(fonte), false);
});

// A leitura já foi uma regex com barra duplicada no index.ts: nenhum token passava e o login parecia falhar.
Deno.test("lerBearer reads a real header and refuses anything else", () => {
  assertEquals(lerBearer("Bearer aaa.bbb-1.ccc_2"), "aaa.bbb-1.ccc_2");
  assertEquals(lerBearer("bearer aaa.bbb.ccc"), "aaa.bbb.ccc");
  for (const invalido of [null, "", "Bearer", "Bearer ", "Basic abc", "Bearer a b"]) {
    assertEquals(lerBearer(invalido), null);
  }
});
