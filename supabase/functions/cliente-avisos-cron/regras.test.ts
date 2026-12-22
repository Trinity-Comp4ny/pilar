import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { avisarConferencias, type Conferencia, enviarLembretes, type Lembrete, type ResultadoEnvio } from "./regras.ts";

const conferencia = (informe: string, email: string) => ({ informe_id: informe, cliente_email: email }) as Conferencia;
const lembrete = (id: string) => ({ cobranca_id: id }) as Lembrete;

function deps<T>(id: (t: T) => string, respostas: Record<string, ResultadoEnvio | Error>) {
  const marcados: string[] = [];
  const falhas: string[] = [];
  return {
    marcados,
    falhas,
    enviar: (t: T) => {
      const r = respostas[id(t)] ?? { ok: true as const };
      return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
    },
    marcar: (t: T) => {
      marcados.push(id(t));
      return Promise.resolve();
    },
    aoFalhar: (t: T) => {
      falhas.push(id(t));
    },
  };
}

Deno.test("conferência: avisa todos os acessos e marca o informe uma vez", async () => {
  const d = deps<Conferencia>((c) => c.cliente_email, {});
  const r = await avisarConferencias([conferencia("i1", "a@x.com"), conferencia("i1", "b@x.com")], d);
  assertEquals(r, { enviados: 2, falhas: 0 });
  assertEquals(d.marcados, ["a@x.com"]);
});

Deno.test("conferência: falha em um acesso deixa o informe para a próxima rodada, sem travar os outros", async () => {
  const d = deps<Conferencia>((c) => c.cliente_email, { "b@x.com": new Error("fora do ar") });
  const linhas = [conferencia("i1", "a@x.com"), conferencia("i1", "b@x.com"), conferencia("i2", "c@x.com")];
  assertEquals(await avisarConferencias(linhas, d), { enviados: 2, falhas: 1 });
  assertEquals(d.marcados, ["c@x.com"]);
  assertEquals(d.falhas, ["b@x.com"]);
});

Deno.test("lembrete: só vira enviada o que saiu", async () => {
  const d = deps<Lembrete>((l) => l.cobranca_id, {
    bloqueado: { ok: false, skipped: "suprimido" },
    desligado: { ok: false, skipped: "dry_run" },
    repetido: { ok: false, skipped: "duplicado" },
    quebrado: new Error("fora do ar"),
  });
  const r = await enviarLembretes(["bloqueado", "desligado", "repetido", "quebrado", "ok"].map(lembrete), d);
  assertEquals(r, { enviados: 2, falhas: 1 });
  assertEquals(d.marcados, ["repetido", "ok"]);
});
