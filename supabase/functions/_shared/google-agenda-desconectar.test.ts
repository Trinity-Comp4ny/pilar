import { assert, assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { cifrar } from "./google-drive.ts";
import { desconectarAgenda, desconectarContasEncerradas } from "./google-agenda-desconectar.ts";

const ID = "00000000-0000-0000-0000-0000000000aa";
const CHAVE = btoa("0".repeat(32));
const env = () => CHAVE;

type Linha = Record<string, unknown>;

/** Banco falso em memória, só com os filtros que a desconexão usa. */
function falso(tabelas: Record<string, Linha[]>, falhaEm?: string) {
  const consulta = (tabela: string, apagar: boolean) => {
    const filtros: ((l: Linha) => boolean)[] = [];
    const executar = () => {
      if (apagar && falhaEm === tabela) return { data: null, error: { message: "falhou" } };
      const todas = tabelas[tabela] ?? [];
      const achadas = todas.filter((l) => filtros.every((f) => f(l)));
      if (apagar) tabelas[tabela] = todas.filter((l) => !achadas.includes(l));
      return { data: achadas, error: null };
    };
    const q = {
      eq: (c: string, v: unknown) => (filtros.push((l) => l[c] === v), q),
      neq: (c: string, v: unknown) => (filtros.push((l) => l[c] !== v), q),
      in: (c: string, v: unknown[]) => (filtros.push((l) => v.includes(l[c])), q),
      not: (c: string) => (filtros.push((l) => l[c] != null), q),
      limit: () => q,
      maybeSingle: () => Promise.resolve({ data: executar().data?.[0] ?? null, error: null }),
      then: (ok: (r: unknown) => unknown) => Promise.resolve(executar()).then(ok),
    };
    return q;
  };
  return {
    from: (t: string) => ({ select: () => consulta(t, false), delete: () => consulta(t, true) }),
  } as unknown as SupabaseClient;
}

async function banco(drive: Linha[] = []) {
  return {
    google_agenda_conexoes: [
      { usuario_id: ID, google_email: "ana@exemplo.com", refresh_token_cifrado: await cifrar("token-ana", CHAVE) },
    ] as Linha[],
    google_agenda_calendarios: [{ usuario_id: ID }] as Linha[],
    agenda_eventos_google: [{ usuario_id: ID }, { usuario_id: "outra" }] as Linha[],
    google_drive_conexoes: drive,
    profiles: [{ id: ID, desativado_em: "2026-12-01" }] as Linha[],
  };
}

function revogacoes() {
  const tokens: string[] = [];
  return { tokens, revogarNoGoogle: (t: string) => (tokens.push(t), Promise.resolve()) };
}

Deno.test("revoga no Google e apaga só o que é da pessoa", async () => {
  const t = await banco();
  const r = revogacoes();
  assertEquals(await desconectarAgenda(falso(t), ID, { env, ...r }), { ok: true });
  assertEquals(r.tokens, ["token-ana"]);
  assertEquals(t.google_agenda_conexoes, []);
  assertEquals(t.google_agenda_calendarios, []);
  assertEquals(t.agenda_eventos_google, [{ usuario_id: "outra" }]);
});

Deno.test("conta que também é o Drive do escritório não é revogada", async () => {
  const t = await banco([{ empresa_id: "e", google_email: "ana@exemplo.com" }]);
  const r = revogacoes();
  await desconectarAgenda(falso(t), ID, { env, ...r });
  assertEquals(r.tokens, []);
  assertEquals(t.google_agenda_conexoes, []);
});

Deno.test("Google fora do ar não impede de apagar", async () => {
  const t = await banco();
  const revogarNoGoogle = () => Promise.reject(new Error("fora do ar"));
  assertEquals(await desconectarAgenda(falso(t), ID, { env, revogarNoGoogle }), { ok: true });
  assertEquals(t.google_agenda_conexoes, []);
});

Deno.test("falha ao apagar mantém a conexão para tentar de novo", async () => {
  const t = await banco();
  const r = await desconectarAgenda(falso(t, "agenda_eventos_google"), ID, { env, ...revogacoes() });
  assert(!r.ok);
  assertEquals(t.google_agenda_conexoes.length, 1);
});

Deno.test("o cron limpa a agenda de conta já encerrada", async () => {
  const t = await banco();
  assertEquals(await desconectarContasEncerradas(falso(t), { env, ...revogacoes() }), 1);
  assertEquals(t.google_agenda_conexoes, []);
});
