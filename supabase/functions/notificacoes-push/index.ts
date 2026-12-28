/**
 * notificacoes-push: leva a notificação da central para a Central de
 * Notificações do computador e do celular (Web Push).
 *
 * Deploy: supabase functions deploy notificacoes-push --no-verify-jwt
 * Chamada pelo gatilho `trg_notificacoes_push_disparar` (migration
 * 20261235840000), com o CRON_SECRET no header:
 *   POST { "ids": [...] }  notificações recém-criadas, já filtradas por
 *                          preferência e por quem tem aparelho inscrito.
 *
 * Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:).
 * Sem as chaves, responde 200 e não envia (ambiente sem push configurado).
 */

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

import { createLogger } from "../_shared/logger.ts";
import { recordMetric, withSentry } from "../_shared/sentry.ts";
import { cronAutorizado } from "../_shared/cron-auth.ts";
import { fetchComTempo } from "../_shared/http.ts";
import { inscricaoMorta, montarRequisicao, type ChavesVapid } from "../_shared/webpush.ts";
import { destinoDePush } from "./destino.ts";
import { conteudoDoAviso, idsValidos, type NotificacaoPush } from "./conteudo.ts";

const log = createLogger("notificacoes-push");

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";
const VAPID: ChavesVapid = {
  publica: Deno.env.get("VAPID_PUBLIC_KEY") ?? "",
  privada: Deno.env.get("VAPID_PRIVATE_KEY") ?? "",
  assunto: Deno.env.get("VAPID_SUBJECT") ?? "",
};

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

serve(
  withSentry("notificacoes-push", async (req) => {
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
    if (!cronAutorizado(req.headers, CRON_SECRET)) {
      log.warn("chamada não autorizada");
      return json({ error: "Unauthorized" }, 401);
    }

    let body: { ids?: unknown };
    try {
      body = (await req.json()) as { ids?: unknown };
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    const ids = idsValidos(body.ids);
    if (!ids) return json({ error: "ids deve ser uma lista de 1 a 500 uuids" }, 400);

    if (!VAPID.publica || !VAPID.privada || !VAPID.assunto) {
      log.warn("VAPID não configurado, push pulado");
      return json({ enviados: 0, motivo: "vapid_ausente" }, 200);
    }

    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // Confere de novo no envio: entre o INSERT e aqui a pessoa pode ter lido,
    // arquivado ou desligado a categoria.
    const { data: elegiveis, error: errEleg } = await supabase.rpc("notificacoes_elegiveis_push", { p_ids: ids });
    if (errEleg) throw errEleg;
    const idsFinais = (elegiveis as string[] | null) ?? [];
    if (idsFinais.length === 0) return json({ enviados: 0 }, 200);

    const { data: notificacoes, error: errNot } = await supabase
      .from("notificacoes")
      .select("id, destinatario_id, empresa_id, categoria, severidade, titulo, mensagem, link")
      .in("id", idsFinais);
    if (errNot) throw errNot;

    const destinatarios = [...new Set((notificacoes ?? []).map((n) => n.destinatario_id))];
    const { data: aparelhos, error: errAp } = await supabase
      .from("push_inscricoes")
      .select("id, user_id, empresa_id, endpoint, p256dh, auth")
      .in("user_id", destinatarios);
    if (errAp) throw errAp;

    let enviados = 0;
    let falhas = 0;
    const mortos: string[] = [];
    const usados: string[] = [];

    for (const n of (notificacoes ?? []) as NotificacaoPush[]) {
      const alvos = (aparelhos ?? []).filter((a) => a.user_id === n.destinatario_id && a.empresa_id === n.empresa_id);
      for (const a of alvos) {
        if (!destinoDePush(a.endpoint)) {
          mortos.push(a.id);
          continue;
        }
        try {
          const r = await montarRequisicao(a, conteudoDoAviso(n), VAPID, {
            urgencia: n.severidade === "critical" || n.severidade === "high" ? "high" : "normal",
          });
          const res = await fetchComTempo(r.url, { method: "POST", headers: r.headers, body: r.body }, 10_000);
          if (res.ok) {
            enviados++;
            usados.push(a.id);
          } else if (inscricaoMorta(res.status)) {
            mortos.push(a.id);
          } else {
            falhas++;
            log.warn("serviço de push recusou", { status: res.status, host: new URL(a.endpoint).host });
          }
          await res.body?.cancel();
        } catch (e) {
          falhas++;
          log.warn("falha ao enviar push", { erro: e instanceof Error ? e.message : String(e) });
        }
      }
    }

    if (mortos.length > 0) await supabase.from("push_inscricoes").delete().in("id", mortos);
    if (usados.length > 0) {
      await supabase
        .from("push_inscricoes")
        .update({ ultimo_envio: new Date().toISOString() })
        .in("id", [...new Set(usados)]);
    }

    recordMetric("notificacoes_push.enviados", enviados);
    log.info("push enviado", { notificacoes: idsFinais.length, enviados, falhas, removidos: mortos.length });
    return json({ enviados, falhas, removidos: mortos.length }, 200);
  })
);
