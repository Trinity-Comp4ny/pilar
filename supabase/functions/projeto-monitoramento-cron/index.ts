// Cron interno. O deploy por si só não ativa o monitoramento: flag + opt-in + agendamento.
import {
  createClient,
  type SupabaseClient,
} from "https://esm.sh/@supabase/supabase-js@2";
import { cronAutorizado } from "../_shared/cron-auth.ts";
import { ambienteDrive } from "../_shared/google-drive-conexao.ts";
import { cifrar, decifrar, tokenDeAcesso } from "../_shared/google-drive.ts";
import { fetchComTempo } from "../_shared/http.ts";
import { observar, type Resultado } from "./observacao.ts";
import { withSentry } from "../_shared/sentry.ts";

type Job = {
  id: string;
  lease: string;
  empresa_id: string;
  titular_id: string;
  conexao_versao: string;
  fonte: "drive" | "autodesk";
  pasta_id: string | null;
  projeto_externo: string | null;
  recurso_externo: string | null;
};

async function drive(svc: SupabaseClient, job: Job): Promise<Resultado> {
  const amb = ambienteDrive();
  if (!amb || !job.pasta_id) return { estado: "erro" };
  // O Postgres compara o timestamp exato (inclusive microssegundos) antes de devolver a credencial.
  const { data: c, error } = await svc
    .from("google_drive_conexoes")
    .select("refresh_token_cifrado,updated_at")
    .eq("empresa_id", job.empresa_id)
    .eq("updated_at", job.conexao_versao)
    .maybeSingle();
  if (error || !c) return { estado: "erro" };
  const refresh = await decifrar(c.refresh_token_cifrado, amb.chaveToken);
  const token = await tokenDeAcesso(amb, refresh, (u, init) =>
    fetchComTempo(u as string | URL, { ...init, redirect: "error" }, 8000),
  );
  return observar("drive", token, job.pasta_id, null, job.id);
}

async function tokenAutodesk(
  svc: SupabaseClient,
  job: Job,
): Promise<string | null> {
  const key = Deno.env.get("AUTODESK_TOKEN_KEY");
  const client = Deno.env.get("AUTODESK_CLIENT_ID");
  const secret = Deno.env.get("AUTODESK_CLIENT_SECRET");
  if (
    !key ||
    !client ||
    !secret ||
    !job.projeto_externo ||
    !job.recurso_externo
  )
    return null;
  const { data: c, error } = await svc
    .from("autodesk_conexoes")
    .select("tokens,expira_em")
    .eq("empresa_id", job.empresa_id)
    .eq("usuario_id", job.titular_id)
    .eq("monitoramento_geracao", job.conexao_versao)
    .maybeSingle();
  if (error || !c) return null;
  let t = JSON.parse(await decifrar(c.tokens, key));
  if (Date.parse(c.expira_em) <= Date.now() + 30000) {
    const res = await fetchComTempo(
      "https://developer.api.autodesk.com/authentication/v2/token",
      {
        method: "POST",
        headers: { Authorization: "Basic " + btoa(client + ":" + secret) },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: t.refresh_token,
        }),
        redirect: "error",
      },
      8000,
    );
    if (!res.ok) return null;
    t = await res.json();
    if (
      typeof t.access_token !== "string" ||
      typeof t.refresh_token !== "string" ||
      !(t.expires_in > 0)
    )
      return null;
    const saved = await svc
      .from("autodesk_conexoes")
      .update({
        tokens: await cifrar(JSON.stringify(t), key),
        expira_em: new Date(Date.now() + t.expires_in * 1000).toISOString(),
      })
      .eq("empresa_id", job.empresa_id)
      .eq("usuario_id", job.titular_id)
      .eq("monitoramento_geracao", job.conexao_versao)
      .eq("tokens", c.tokens)
      .select("usuario_id")
      .maybeSingle();
    if (saved.error || !saved.data) return null;
  }
  if (typeof t.access_token !== "string") return null;
  return t.access_token;
}

Deno.serve(
  withSentry("projeto-monitoramento-cron", async (req) => {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    if (!cronAutorizado(req.headers, Deno.env.get("CRON_SECRET") ?? ""))
      return new Response(null, { status: 401 });
    if (Deno.env.get("PROJETO_MONITORAMENTO_ENABLED") !== "true")
      return new Response(null, { status: 204 });
    try {
      const svc = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      );
      const { data, error } = await svc.rpc(
        "projeto_monitoramento_reivindicar",
      );
      if (error || !Array.isArray(data) || data.length > 4)
        return new Response(null, { status: 503 });
      const tokens = new Map<string, Promise<string | null>>();
      const outcomes = await Promise.all(
        (data as Job[]).map(async (job) => {
          let result: Resultado;
          try {
            if (job.fonte === "drive") result = await drive(svc, job);
            else if (
              job.fonte === "autodesk" &&
              job.recurso_externo &&
              job.projeto_externo
            ) {
              const k = JSON.stringify([
                job.empresa_id,
                job.titular_id,
                job.conexao_versao,
              ]);
              if (!tokens.has(k)) tokens.set(k, tokenAutodesk(svc, job));
              const token = await tokens.get(k);
              result = token
                ? await observar(
                    "autodesk",
                    token,
                    job.recurso_externo,
                    job.projeto_externo,
                    job.id,
                  )
                : { estado: "erro" };
            } else result = { estado: "erro" };
          } catch {
            result = { estado: "erro" };
          }
          const saved = await svc.rpc("projeto_monitoramento_registrar", {
            p_id: job.id,
            p_lease: job.lease,
            p_estado: result.estado,
            ...(result.estado === "ok" ? { p_snapshot: result.snapshot } : {}),
          });
          return !saved.error && saved.data === true;
        }),
      );
      // Resposta agregada, nunca IDs, dados de projeto ou detalhes de credenciais.
      return Response.json(
        {
          processados: outcomes.filter(Boolean).length,
          reivindicados: outcomes.length,
        },
        { status: outcomes.every(Boolean) ? 200 : 503 },
      );
    } catch {
      return new Response(null, { status: 503 });
    }
  }),
);
