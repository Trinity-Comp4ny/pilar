import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * This is a stateless OAuth resource server: there is no Supabase Auth session
 * stored in the Edge function. getUser() without an argument looks for a local
 * Auth session, so it rejects even a freshly issued OAuth JWT. The token is
 * verified remotely by GoTrue; do not decode claims without verification.
 */
export function verificarUsuarioOAuth(db: SupabaseClient, jwt: string) {
  return db.auth.getUser(jwt);
}

/** Token do header Authorization, ou null. O esquema não diferencia maiúsculas (RFC 9110). */
export function lerBearer(header: string | null): string | null {
  return /^Bearer\s+(\S+)$/i.exec(header?.trim() ?? "")?.[1] ?? null;
}
