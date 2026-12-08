import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { captureException, withSentry } from "../_shared/sentry.ts";
import {
  authenticateUser,
  isUUID,
  jsonResponse,
  optionsResponse,
  recusarAppExterno,
  safeErrorResponse,
} from "../_shared/cors.ts";
import { RateLimiter } from "../_shared/rate-limiter.ts";
import { executarJob } from "./google.ts";

// SPEC 174: o app chama depois do envio; o job lê a fila inteira. Sem as variáveis, não faz nada.
const limiter = new RateLimiter(6, 60_000);

serve(
  withSentry("obra-projeto-ler", async (req) => {
    if (req.method === "OPTIONS") return optionsResponse(req);
    if (req.method !== "POST") return safeErrorResponse(405, "Method not allowed", req);

    const auth = await authenticateUser(req);
    if (auth.error) return auth.error;
    const recusa = recusarAppExterno(req);
    if (recusa) return recusa;

    const { obra_id } = (await req.json().catch(() => ({}))) as { obra_id?: string };
    if (!isUUID(obra_id)) return safeErrorResponse(400, "Obra inválida", req);

    // RLS: só dispara quem enxerga um arquivo na fila desta obra
    const { data, error } = await auth.supabase
      .from("obra_projeto_arquivo")
      .select("empresa_id")
      .eq("obra_id", obra_id)
      .eq("status", "na_fila")
      .limit(1);
    if (error) return safeErrorResponse(500, "Não foi possível iniciar a leitura", req);
    if (!data?.length) return jsonResponse({ success: true, disparado: false }, 200, req);
    if (!limiter.allow(data[0].empresa_id)) return safeErrorResponse(429, "Rate limit excedido", req);

    const provedor = Deno.env.get("LEITOR_PROVEDOR");
    const job = Deno.env.get("LEITOR_JOB");
    if (!provedor || !job) return jsonResponse({ success: true, disparado: false }, 200, req);

    try {
      const login = req.headers.get("Authorization")!.slice("Bearer ".length);
      await executarJob(login, provedor, job);
    } catch (err) {
      await captureException(err, { fn: "obra-projeto-ler" });
      return safeErrorResponse(502, "Não foi possível iniciar a leitura", req);
    }
    return jsonResponse({ success: true, disparado: true }, 200, req);
  })
);
