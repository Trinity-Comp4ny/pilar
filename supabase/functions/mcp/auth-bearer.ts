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
