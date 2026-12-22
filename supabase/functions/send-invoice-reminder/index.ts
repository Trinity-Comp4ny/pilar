import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { withSentry } from "../_shared/sentry.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

import { authenticateUser, jsonResponse, optionsResponse, safeErrorResponse } from "../_shared/cors.ts";
import { sendEmail, templateCobrancaDireta } from "../_shared/email/index.ts";
import { EMAIL_RE } from "../_shared/validators.ts";
import { createLogger } from "../_shared/logger.ts";
import { getRateLimitKey, RateLimiter } from "../_shared/rate-limiter.ts";
import { COMPROVANTE_EM_CONFERENCIA, comprovanteEmConferencia } from "../_shared/pagamento-informado.ts";
import { lerJson } from "../_shared/schemas.ts";
import { lerEntrada } from "./entrada.ts";
import { lembreteVencido, parcelaEmAberto, podeEnviarLembrete } from "./regras.ts";

const log = createLogger("send-invoice-reminder");

// 30 cobranças por usuário por hora
const limiter = new RateLimiter(30, 60 * 60_000);

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

function formatDate(iso: string): string {
  try {
    return new Date(iso + "T00:00:00").toLocaleDateString("pt-BR");
  } catch {
    return iso;
  }
}

serve(
  withSentry("send-invoice-reminder", async (req) => {
    if (req.method === "OPTIONS") return optionsResponse(req);
    if (req.method !== "POST") return safeErrorResponse(405, "Method not allowed", req);

    const auth = await authenticateUser(req);
    if (auth.error) return auth.error;

    const key = getRateLimitKey(req, auth.user.id);
    if (!limiter.allow(key)) {
      const headers = limiter.retryAfterHeaders(key);
      return new Response(JSON.stringify({ success: false, error: "Rate limit excedido" }), {
        status: 429,
        headers: { "Content-Type": "application/json", ...headers },
      });
    }
    const { supabase: supabaseClient, user } = auth;

    try {
      const { data: profile, error: profileError } = await supabaseClient
        .from("profiles")
        .select("empresa_id, role")
        .eq("id", user.id)
        .single();

      if (profileError || !profile?.empresa_id) return safeErrorResponse(403, "Perfil sem empresa", req);
      if (!podeEnviarLembrete(profile.role)) {
        return safeErrorResponse(403, "Sem permissão para enviar cobrança", req);
      }

      const entrada = lerEntrada(await lerJson(req));
      if (!entrada.ok) return safeErrorResponse(400, entrada.error, req);
      const { receita_id } = entrada.data;

      const supabaseAdmin = createClient(
        Deno.env.get("SUPABASE_URL") ?? "",
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
      );

      const { data: receita, error: receitaError } = await supabaseAdmin
        .from("receitas")
        .select(
          "id, descricao, valor, data_vencimento, status, empresa_id, cliente_id, clientes(nome, email), empresas(nome, email, pix_chave, pix_instrucoes)"
        )
        .eq("id", receita_id)
        .single();

      if (receitaError || !receita) return safeErrorResponse(404, "Receita não encontrada", req);

      const rec = receita as unknown as {
        id: string;
        descricao: string;
        valor: number;
        data_vencimento: string;
        status: string;
        empresa_id: string;
        clientes: { nome: string; email: string | null } | null;
        empresas: {
          nome: string;
          email: string | null;
          pix_chave: string | null;
          pix_instrucoes: string | null;
        };
      };

      if (rec.empresa_id !== profile.empresa_id) return safeErrorResponse(403, "Acesso negado", req);

      if (!parcelaEmAberto(rec.status)) {
        return safeErrorResponse(409, "Esta parcela não está em aberto", req);
      }

      if (await comprovanteEmConferencia(supabaseAdmin, rec.id)) {
        return safeErrorResponse(409, COMPROVANTE_EM_CONFERENCIA, req);
      }

      const clienteEmail = rec.clientes?.email;
      if (!clienteEmail || !EMAIL_RE.test(clienteEmail)) {
        return safeErrorResponse(400, "Cliente sem email válido cadastrado", req);
      }

      if (!rec.empresas.email)
        return safeErrorResponse(422, "Cadastre o e-mail da empresa em Configurações para enviar ao cliente", req);

      const hoje = new Date().toISOString().split("T")[0];
      const vencida = lembreteVencido(rec.data_vencimento, rec.status, hoje);

      await sendEmail({
        classe: "escritorio",
        tipo: vencida ? "cobranca_atraso" : "cobranca_lembrete",
        to: clienteEmail,
        empresa: {
          id: rec.empresa_id,
          nome: rec.empresas.nome,
          email: rec.empresas.email,
        },
        idempotencyKey: `cobranca-${rec.id}-${hoje}`,
        referencia: { tipo: "receita", id: rec.id },
        ...templateCobrancaDireta({
          clienteNome: rec.clientes?.nome || "Cliente",
          empresaNome: rec.empresas.nome,
          descricao: rec.descricao,
          valorFormatado: formatCurrency(Number(rec.valor)),
          dataVencimento: formatDate(rec.data_vencimento),
          vencida,
          pixChave: rec.empresas.pix_chave || undefined,
          pixInstrucoes: rec.empresas.pix_instrucoes || undefined,
        }),
      });

      return jsonResponse({ success: true, email: clienteEmail, vencida }, 200, req);
    } catch (err) {
      log.error("send invoice reminder failed", err, { user_id: user.id });
      return safeErrorResponse(
        500,
        `Erro ao enviar cobrança: ${err instanceof Error ? err.message : "desconhecido"}`,
        req
      );
    }
  })
);
