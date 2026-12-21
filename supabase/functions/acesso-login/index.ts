import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withSentry } from "../_shared/sentry.ts";
import { getCorsHeaders } from "../_shared/cors.ts";
import { createLogger } from "../_shared/logger.ts";
import { checkDbRateLimit, getClientKey } from "../_shared/db-rate-limit.ts";
import { clientIp } from "../_shared/client-ip.ts";
import { fetchComTempo } from "../_shared/http.ts";
import { aprovado, formularioVerificacao } from "../turnstile-verify/entrada.ts";
import { chamadaRpc, entradaLogin } from "./entrada.ts";

const log = createLogger("acesso-login");

// Porta de entrada do login de Pilar Campo e Portal do cliente. Confere o Turnstile
// (quando TURNSTILE_SECRET_KEY existe) e só então chama campo_login/portal_login com
// a service_role. O IP real segue em x-pilar-client-ip: o SQL só confia nele para
// service_role (migration 20261254). Etapa 1: as RPCs ainda aceitam chamada direta.
serve(
  withSentry("acesso-login", async (req) => {
    const corsHeaders = getCorsHeaders(req);
    const json = (corpo: unknown, status = 200, extra: Record<string, string> = {}) =>
      new Response(JSON.stringify(corpo), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json", ...extra },
      });

    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

    const url = Deno.env.get("SUPABASE_URL") ?? "";
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const ip = clientIp(req) ?? "";
    const admin = createClient(url, key, {
      auth: { persistSession: false },
      global: { headers: ip ? { "x-pilar-client-ip": ip } : {} },
    });

    const rl = await checkDbRateLimit(admin, {
      bucket: "acesso_login",
      key: getClientKey(req),
      max: 60,
      windowSeconds: 60,
    });
    if (rl.rpcError) {
      log.error("rate limit check failed (fail-closed)", { rpcError: rl.rpcError });
      return json({ error: "temporarily-unavailable" }, 503);
    }
    if (!rl.allowed) return json({ error: "rate-limited" }, 429, { "Retry-After": "60" });

    const entrada = entradaLogin(await req.json().catch(() => null));
    if (!entrada) return json({ error: "invalid-request" }, 400);

    try {
      const secret = Deno.env.get("TURNSTILE_SECRET_KEY");
      if (secret) {
        if (!entrada.token) return json({ error: "captcha-required" }, 403);
        const res = await fetchComTempo(
          "https://challenges.cloudflare.com/turnstile/v0/siteverify",
          { method: "POST", body: formularioVerificacao(secret, entrada.token, ip) },
          8_000
        );
        if (!aprovado(await res.json().catch(() => null))) return json({ error: "captcha-failed" }, 403);
      }

      const { nome, args } = chamadaRpc(entrada);
      const { data, error } = await admin.rpc(nome, args);
      if (error) {
        // portal_login lança "Muitas tentativas…" quando o limite estoura.
        if (/Muitas tentativas/i.test(error.message))
          return json({ error: "rate-limited", message: error.message }, 429);
        log.error("rpc de login falhou", { tipo: entrada.tipo, code: error.code });
        return json({ error: "internal" }, 500);
      }
      return json({ data });
    } catch (e: unknown) {
      log.error("acesso-login falhou", e);
      return json({ error: "internal" }, 500);
    }
  })
);
