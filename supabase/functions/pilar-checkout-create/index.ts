/**
 * pilar-checkout-create — endpoint público de checkout da plataforma Pilar.
 *
 * Deploy: supabase functions deploy pilar-checkout-create --no-verify-jwt
 *
 * Cria pending_signup + customer Asaas + subscription recorrente.
 * Retorna payload pro front renderizar a confirmação (cartão) ou PIX/boleto embed.
 */

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { withSentry } from "../_shared/sentry.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { jsonResponse, optionsResponse } from "../_shared/cors.ts";
import {
  createCustomer,
  createPixAutomaticAuthorization,
  createSubscription,
  desligarAvisoDeRecebimento,
  findCustomerByCpfCnpj,
  getPixQrCode,
  getSubscriptionPayments,
  type AsaasPayment,
} from "../_shared/asaas-platform.ts";
import { createLogger } from "../_shared/logger.ts";
import { checkDbRateLimit, getClientKey } from "../_shared/db-rate-limit.ts";
import { parseOr400 } from "../_shared/schemas.ts";
import { clientIp } from "../_shared/client-ip.ts";
import { cartaoRecusado, type CheckoutPayload, checkoutSchema, origemDoCheckout } from "./entrada.ts";
import {
  contratoDoSignup,
  frequenciaPixAutomatico,
  metadataDaCobranca,
  metadataDoPixAutomatico,
  statusInicialDoSignup,
  valorDoPlano,
  VALIDADE_QR_PIX_AUTOMATICO_SEGUNDOS,
} from "./regras.ts";

const log = createLogger("pilar-checkout-create");

function todayISO(): string {
  return new Date().toISOString().split("T")[0];
}

// Mesma resposta para "já tem conta" e "checkout em andamento": a resposta não confirma
// que o e-mail é de cliente (o limite por IP segura a varredura em massa).
const EMAIL_INDISPONIVEL =
  "Não foi possível iniciar o checkout com esse e-mail. Se você já tem conta, faça login em /login; se acabou de tentar, verifique sua caixa de entrada ou aguarde alguns minutos.";

serve(
  withSentry("pilar-checkout-create", async (req) => {
    if (req.method === "OPTIONS") return optionsResponse(req);
    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405, req);
    }

    const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return jsonResponse({ error: "JSON inválido" }, 400, req);
    }

    const parsed = parseOr400(checkoutSchema, raw);
    if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400, req);
    const body: CheckoutPayload = parsed.data;
    const email = body.email;

    // --- Rate limit por IP (DB, atômico cross-instance) ---
    const rl = await checkDbRateLimit(admin, {
      bucket: "checkout_create",
      key: getClientKey(req),
      max: 5,
      windowSeconds: 3600,
    });
    if (rl.rpcError) {
      log.error("rate limit check failed — rejecting request (fail-closed)", { rpcError: rl.rpcError });
      return jsonResponse({ error: "Serviço temporariamente indisponível. Tente novamente em instantes." }, 503, req);
    }
    if (!rl.allowed) {
      return jsonResponse({ error: "Muitas tentativas. Aguarde antes de tentar novamente." }, 429, req);
    }

    // --- Email já existe? ---
    try {
      const { data: existing } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();

      if (existing) {
        return jsonResponse({ error: EMAIL_INDISPONIVEL }, 409, req);
      }
    } catch {
      // segue
    }

    // --- Signup pendente duplicado? ---
    try {
      const { data: pendingSignup } = await admin
        .from("pilar_pending_signups")
        .select("id, payment_status")
        .eq("email", email)
        .eq("payment_status", "pending")
        .maybeSingle();

      if (pendingSignup) {
        return jsonResponse({ error: EMAIL_INDISPONIVEL }, 409, req);
      }
    } catch {
      // segue
    }

    // --- Plano ---
    const { data: plan, error: planErr } = await admin
      .from("pilar_subscription_plans")
      .select("id, slug, nome, preco_mensal, preco_anual, ativo")
      .eq("slug", body.plan_slug)
      .eq("ativo", true)
      .maybeSingle();

    if (planErr || !plan) {
      return jsonResponse({ error: "Plano não encontrado" }, 404, req);
    }

    const value = valorDoPlano(plan, body.billing_cycle);
    if (value == null) {
      return jsonResponse({ error: "Valor do plano indisponível" }, 400, req);
    }

    // --- Cria pending_signup (antes do Asaas, pra ter externalReference) ---
    const { data: signup, error: signupErr } = await admin
      .from("pilar_pending_signups")
      .insert({
        email,
        nome: body.nome.trim(),
        company_name: body.company_name.trim(),
        cpf_cnpj: body.cpf_cnpj.replace(/\D/g, ""),
        telefone: body.telefone?.replace(/\D/g, "") ?? null,
        plan_id: plan.id,
        billing_cycle: body.billing_cycle,
        billing_type: body.billing_type,
        payment_status: "pending",
        ...origemDoCheckout(body),
      })
      .select("id, checkout_session_token")
      .single();

    if (signupErr || !signup) {
      // 23505 = unique_violation. Reservamos o email atomicamente via índice único parcial
      // (uniq_pending_signup_email_active). Se duas requisições simultâneas chegarem aqui,
      // só uma vence — a outra cai aqui e NÃO toca em Asaas (sem duplicar customer/subscription).
      if (signupErr && (signupErr as { code?: string }).code === "23505") {
        log.warn("checkout duplicado bloqueado pelo unique index", { email });
        return jsonResponse({ error: EMAIL_INDISPONIVEL }, 409, req);
      }
      log.error("signup insert failed", signupErr, { plan_id: plan.id, plan_slug: body.plan_slug });
      return jsonResponse({ error: "Erro ao iniciar checkout" }, 500, req);
    }

    // --- Asaas: customer ---
    let customerId: string;
    try {
      const existing = await findCustomerByCpfCnpj(body.cpf_cnpj);
      if (existing) {
        customerId = existing.id;
      } else {
        const created = await createCustomer({
          name: body.nome.trim(),
          email,
          cpfCnpj: body.cpf_cnpj,
          phone: body.telefone ?? undefined,
          externalReference: `signup:${signup.id}`,
        });
        customerId = created.id;
      }
    } catch (err) {
      log.error("asaas create customer failed", err, { signup_id: signup.id });
      await admin.from("pilar_pending_signups").update({ payment_status: "failed" }).eq("id", signup.id);

      const msg = err instanceof Error ? err.message : "Erro Asaas";
      return jsonResponse({ error: `Falha ao criar cliente: ${msg}` }, 502, req);
    }

    await admin.from("pilar_pending_signups").update({ asaas_customer_id: customerId }).eq("id", signup.id);

    // O aviso "cobrança recebida" do Asaas repete o e-mail de boas-vindas do Pilar. Falha aqui
    // não pode barrar a compra: no pior caso o cliente recebe a mensagem a mais.
    try {
      await desligarAvisoDeRecebimento(customerId);
    } catch (err) {
      log.warn("não desligou o aviso de recebimento do Asaas", { customer_id: customerId, err: String(err) });
    }

    // --- Asaas: Pix Automático (autorização no lugar de subscription) ---
    if (body.billing_type === "PIX_AUTOMATICO") {
      try {
        const autorizacao = await createPixAutomaticAuthorization({
          customerId,
          frequency: frequenciaPixAutomatico(body.billing_cycle),
          contractId: contratoDoSignup(signup.id),
          startDate: todayISO(),
          value,
          description: `Pilar ${plan.nome}`.slice(0, 35),
          immediateQrCode: {
            expirationSeconds: VALIDADE_QR_PIX_AUTOMATICO_SEGUNDOS,
            originalValue: value,
            description: `Pilar ${plan.nome}`.slice(0, 35),
          },
        });

        const metadata = metadataDoPixAutomatico(value, body.billing_cycle, autorizacao, new Date());
        await admin
          .from("pilar_pending_signups")
          .update({
            asaas_pix_authorization_id: autorizacao.id,
            asaas_subscription_id: autorizacao.subscriptionId ?? null,
            payment_metadata: metadata,
            payment_status: "pending",
          })
          .eq("id", signup.id);

        return jsonResponse(
          {
            success: true,
            session_token: signup.checkout_session_token,
            billing_type: body.billing_type,
            payment_status: "pending",
            plan: { slug: plan.slug, nome: plan.nome, cycle: body.billing_cycle, value },
            metadata,
          },
          200,
          req
        );
      } catch (err) {
        // Conta não liberada, CNPJ novo demais ou banco fora da cobertura: o usuário
        // precisa de caminho. 422 com código estável para o front oferecer cartão/boleto.
        await admin.from("pilar_pending_signups").update({ payment_status: "failed" }).eq("id", signup.id);
        const msg = err instanceof Error ? err.message : "Erro Asaas";
        log.warn("pix automático indisponível", { signup_id: signup.id, error: msg });
        return jsonResponse(
          {
            error: "O Pix Automático não está disponível para este cadastro. Escolha cartão ou boleto para continuar.",
            code: "pix_automatico_indisponivel",
          },
          422,
          req
        );
      }
    }

    // --- Asaas: subscription ---
    const remoteIp = clientIp(req) ?? undefined;

    let subscriptionId: string;
    let firstPayment: AsaasPayment | null = null;

    try {
      const sub = await createSubscription({
        customer: customerId,
        billingType: body.billing_type,
        value,
        cycle: body.billing_cycle === "yearly" ? "YEARLY" : "MONTHLY",
        nextDueDate: todayISO(),
        description: `Pilar ${plan.nome} — assinatura ${body.billing_cycle === "yearly" ? "anual" : "mensal"}`,
        externalReference: signup.id,
        ...(body.billing_type === "CREDIT_CARD" && body.credit_card && body.credit_card_holder_info
          ? {
              creditCard: body.credit_card,
              creditCardHolderInfo: body.credit_card_holder_info,
              remoteIp,
            }
          : {}),
      });
      subscriptionId = sub.id;

      const payments = await getSubscriptionPayments(subscriptionId);
      firstPayment = payments[0] ?? null;
    } catch (err) {
      await admin.from("pilar_pending_signups").update({ payment_status: "failed" }).eq("id", signup.id);

      const msg = err instanceof Error ? err.message : "Erro Asaas";
      // Cartão recusado pelo banco é desfecho normal, não falha nossa (PILAR-3N/3P/3Q):
      // 422 e warn, sem alerta de erro. Qualquer outra falha do Asaas continua 502 + error.
      if (cartaoRecusado(msg)) {
        log.warn("cartão recusado na assinatura", { signup_id: signup.id, error: msg });
        return jsonResponse({ error: `Falha ao criar assinatura: ${msg}` }, 422, req);
      }
      log.error("asaas create subscription failed", err, { signup_id: signup.id });
      return jsonResponse({ error: `Falha ao criar assinatura: ${msg}` }, 502, req);
    }

    // --- Metadata para o front renderizar ---
    const metadata = metadataDaCobranca(body.billing_type, value, body.billing_cycle, firstPayment);

    if (body.billing_type === "PIX" && firstPayment) {
      try {
        const qr = await getPixQrCode(firstPayment.id);
        metadata.pix = {
          encoded_image: qr.encodedImage,
          payload: qr.payload,
          expiration_date: qr.expirationDate,
        };
      } catch (err) {
        log.warn("pix qr failed", { signup_id: signup.id, payment_id: firstPayment.id, err: String(err) });
      }
    }

    // Status inicial — cartão aprovado na hora atualiza já aqui
    const initialStatus = statusInicialDoSignup(body.billing_type, firstPayment?.status);

    await admin
      .from("pilar_pending_signups")
      .update({
        asaas_subscription_id: subscriptionId,
        asaas_payment_id: firstPayment?.id ?? null,
        payment_metadata: metadata,
        payment_status: initialStatus,
        paid_at: initialStatus === "paid" ? new Date().toISOString() : null,
      })
      .eq("id", signup.id);

    return jsonResponse(
      {
        success: true,
        session_token: signup.checkout_session_token,
        billing_type: body.billing_type,
        payment_status: initialStatus,
        plan: {
          slug: plan.slug,
          nome: plan.nome,
          cycle: body.billing_cycle,
          value,
        },
        metadata,
      },
      200,
      req
    );
  })
);
