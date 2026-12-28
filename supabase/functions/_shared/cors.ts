/**
 * Shared CORS, auth, and response utilities for ALL edge functions.
 *
 * Security:
 *  - ALLOWED_ORIGINS must be configured; empty = reject all cross-origin requests (fail-closed)
 *  - req is REQUIRED in all response helpers to guarantee CORS headers + Vary: Origin
 *  - Bearer token format is validated before forwarding to Supabase
 *  - Security headers (X-Content-Type-Options, X-Frame-Options, Referrer-Policy) applied to every response
 */

import { createClient, type SupabaseClient, type User } from "https://esm.sh/@supabase/supabase-js@2";
import { clientIdDoAppExterno } from "./app-externo.ts";
import { contaBloqueada } from "./conta-bloqueada.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

let _corsWarningLogged = false;

// sentry-trace/baggage: o SDK do browser manda pra ligar o trace do front ao da edge
// (lerSentryTrace em sentry.ts). Liberar ANTES de o front começar a mandar: header
// fora da lista reprova o preflight e derruba a chamada inteira.
const ALLOW_HEADERS = "authorization, x-client-info, apikey, content-type, sentry-trace, baggage";

export function getCorsHeaders(req: Request): Record<string, string> {
  if (!_corsWarningLogged && ALLOWED_ORIGINS.length === 0) {
    console.warn("[cors] ALLOWED_ORIGINS not configured — all cross-origin requests will be rejected");
    _corsWarningLogged = true;
  }

  const origin = (req.headers.get("Origin") ?? "").replace(/\/$/, "");
  const allowed = ALLOWED_ORIGINS.includes(origin) ? origin : "null";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": ALLOW_HEADERS,
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    Vary: "Origin",
    ...(allowed !== "null" && { "Access-Control-Allow-Credentials": "true" }),
  };
}

export const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
};

export function jsonResponse(body: unknown, status: number, req: Request): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...getCorsHeaders(req),
      ...SECURITY_HEADERS,
      "Content-Type": "application/json",
    },
  });
}

export function optionsResponse(req: Request): Response {
  return new Response("ok", {
    headers: {
      ...getCorsHeaders(req),
      Vary: "Origin",
    },
  });
}

export function safeErrorResponse(status: number, message: string, req: Request): Response {
  return jsonResponse({ success: false, error: message }, status, req);
}

/**
 * Returns the origin only if it's in the allowlist. Use for redirectTo URLs — never trust Origin header directly.
 */
export function getTrustedOrigin(req: Request): string | null {
  const origin = (req.headers.get("Origin") ?? "").replace(/\/$/, "");
  return ALLOWED_ORIGINS.includes(origin) ? origin : (ALLOWED_ORIGINS[0] ?? null);
}

// ---------------------------------------------------------------------------
// UUID validation (no external dep; formato 8-4-4-4-12 hex, sem exigir
// nibble de versão/variante — os IDs de seed/teste usam placeholders tipo
// 00000000-0000-0000-0000-000000000001, que são UUID válidos pro Postgres
// mas não passam num regex estrito de RFC 4122 v1-5)
// ---------------------------------------------------------------------------

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUUID(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/**
 * 403 quando o token é de app externo (ChatGPT, Claude: SPEC 151), ou null quando a requisição
 * pode seguir. Chamar logo depois de autenticar o usuário, em toda função que age em nome dele.
 */
export function recusarAppExterno(req: Request): Response | null {
  if (!clientIdDoAppExterno(req.headers.get("Authorization"))) return null;
  return safeErrorResponse(403, "Apps conectados à Pilar têm acesso somente leitura, pelo conector.", req);
}

// A stateless Edge Function has no stored Supabase Auth session. Always pass
// the JWT explicitly to auth.getUser(token), rather than getUser() which relies
// on a cached session. Never log or parse the token as authorization evidence.
export function extrairJwtBearer(req: Request): string | null {
  const header = req.headers.get("Authorization");
  const match = header?.match(/^Bearer\s+([^\s]+)$/i);
  return match?.[1] ?? null;
}

// ---------------------------------------------------------------------------
// Auth — validate Bearer format and return authenticated Supabase client
// ---------------------------------------------------------------------------

type AuthSuccess = { supabase: SupabaseClient; user: User; error?: never };
type AuthFailure = { error: Response; supabase?: never; user?: never };

export async function authenticateUser(req: Request): Promise<AuthSuccess | AuthFailure> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return { error: safeErrorResponse(401, "Authorization token required", req) };
  }

  const jwt = extrairJwtBearer(req);
  if (!jwt) {
    return { error: safeErrorResponse(401, "Invalid authorization format", req) };
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser(jwt);
  if (authError || !user) {
    return { error: safeErrorResponse(401, "User not authenticated", req) };
  }

  // Token de app externo (ChatGPT, Claude) é só leitura e só pelo conector (SPEC 151).
  const appExterno = recusarAppExterno(req);
  if (appExterno) return { error: appExterno };

  if (await contaBloqueada(supabase, user.id)) {
    return { error: safeErrorResponse(403, "Acesso suspenso", req) };
  }

  return { supabase, user };
}
