/**
 * clima-obras-cron: SPEC 226.
 *
 * Deploy: supabase functions deploy clima-obras-cron --no-verify-jwt
 * Agendado por clima_obras_disparar() (pg_cron, 5h50 UTC), com
 *   Authorization: Bearer <CRON_SECRET>
 *
 * Todo dia, antes da varredura da fila de pendências (6h25 UTC), pergunta a quatro modelos
 * de previsão se chove nas obras em aberto e grava o acordo por dia em obra_previsao_dia.
 * Quem decide o que vira pendência é a regra SQL (agente_pendencias_detectar), não esta função.
 *
 * OPEN_METEO_API_KEY (secret, opcional): com ela a consulta vai para o plano comercial.
 */

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { cronAutorizado } from "../_shared/cron-auth.ts";
import { fetchComTempo } from "../_shared/http.ts";
import { createLogger } from "../_shared/logger.ts";
import { withSentryCron } from "../_shared/sentry.ts";
import { agruparPorLocal, emLotes, lerPrevisoes, linhasDaPrevisao, type ObraLocal, urlDaPrevisao } from "./regras.ts";

const log = createLogger("clima-obras-cron");

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";
const OPEN_METEO_API_KEY = Deno.env.get("OPEN_METEO_API_KEY") ?? "";

const LOCAIS_POR_CONSULTA = 50;
const POR_PAGINA = 1000;

serve(
  withSentryCron("clima-obras-cron", "clima-obras-daily", async (req) => {
    if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
    if (!cronAutorizado(req.headers, CRON_SECRET)) return new Response("Unauthorized", { status: 401 });

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

    const obras: ObraLocal[] = [];
    for (let de = 0; ; de += POR_PAGINA) {
      const { data, error } = await admin
        .from("obras")
        .select("id, empresa_id, latitude, longitude")
        .is("deleted_at", null)
        .in("status", ["planejada", "em_andamento", "paralisada"])
        .not("latitude", "is", null)
        .not("longitude", "is", null)
        .order("id")
        .range(de, de + POR_PAGINA - 1);
      if (error) {
        log.error("falha ao listar obras", error);
        return new Response(JSON.stringify({ error: "query failed" }), { status: 500 });
      }
      obras.push(...((data ?? []) as ObraLocal[]));
      if ((data ?? []).length < POR_PAGINA) break;
    }

    const locais = agruparPorLocal(obras);
    const previstoEm = new Date().toISOString();
    let gravadas = 0;
    let falhas = 0;

    // Em série: o provedor limita consultas por minuto e são poucos lotes.
    for (const lote of emLotes(locais, LOCAIS_POR_CONSULTA)) {
      try {
        const res = await fetchComTempo(urlDaPrevisao(lote, OPEN_METEO_API_KEY));
        if (!res.ok) throw new Error(`previsão respondeu ${res.status}`);
        const linhas = linhasDaPrevisao(lote, lerPrevisoes(await res.json(), lote.length), previstoEm);
        const { error } = await admin.from("obra_previsao_dia").upsert(linhas, { onConflict: "obra_id,data" });
        if (error) throw new Error(`falha ao gravar previsão: ${error.message}`);
        gravadas += linhas.length;
      } catch (err) {
        falhas++;
        log.error("falha ao conferir a chuva de um lote de obras", err, { locais: lote.length });
      }
    }

    // Dia que já passou não serve mais à fila.
    const { error: limpezaErr } = await admin
      .from("obra_previsao_dia")
      .delete()
      .lt("data", new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10));
    if (limpezaErr) log.error("falha ao limpar previsão antiga", limpezaErr);

    const resumo = { obras: obras.length, locais: locais.length, dias_gravados: gravadas, falhas };
    await admin.rpc("registrar_heartbeat_agente", {
      p_agent_type: "clima_obras_cron",
      p_status: falhas > 0 ? "partial_failure" : "ok",
      p_detail: resumo,
    });
    log.info("chuva das obras conferida", resumo);

    // Falha vira erro no monitor: sem previsão nova, a fila silencia em vez de avisar errado.
    return new Response(JSON.stringify(resumo), {
      status: falhas > 0 ? 500 : 200,
      headers: { "Content-Type": "application/json" },
    });
  })
);
