/**
 * pilar-token-pack-create — compra avulsa de pacote de tokens (SPEC 077, Fase 3
 * do motor de tokens). Sistema B (Asaas da plataforma).
 *
 * Deploy: supabase functions deploy pilar-token-pack-create
 * (JWT obrigatório — só admin da própria empresa)
 *
 * Cria a cobrança avulsa no Asaas; o crédito no ledger só acontece na confirmação
 * de pagamento, processada por pilar-checkout-webhook.
 */

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { withSentry } from "../_shared/sentry.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { jsonResponse, optionsResponse, recusarAppExterno } from "../_shared/cors.ts";
import { ehAdminDaEmpresa } from "../_shared/admin-auth.ts";
import {
  createCustomer,
  createPayment,
  findCustomerByCpfCnpj,
  getPixQrCode,
  type AsaasPayment,
} from "../_shared/asaas-platform.ts";
import { resolverDadosCliente } from "../_shared/asaas-customer.ts";
import { createLogger } from "../_shared/logger.ts";
import { checkDbRateLimit, getClientKey } from "../_shared/db-rate-limit.ts";
import { parseOr400 } from "../_shared/schemas.ts";
import { clientIp } from "../_shared/client-ip.ts";
import { contaBloqueada } from "../_shared/conta-bloqueada.ts";
import { cobrancaDoTier, purchaseSchema, statusInicialDaCompra, type PurchasePayload, type TierId } from "./compra.ts";

const log = createLogger("pilar-token-pack-create");

function todayISO(): string {
  return new Date().toISOString().split("T")[0];
}

serve(
  withSentry("pilar-token-pack-create", async (req) => {
    if (req.method === "OPTIONS") return optionsResponse(req);
    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed" }, 405, req);
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
      return jsonResponse({ error: "Token obrigatório" }, 401, req);
    }

    const userClient = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_ANON_KEY") ?? "", {
      global: { headers: { Authorization: authHeader } },
    });
    const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

    // --- Auth + role ---
    const {
      data: { user },
      error: userErr,
    } = await userClient.auth.getUser();

    if (userErr || !user) {
      return jsonResponse({ error: "Não autenticado" }, 401, req);
    }
    // Token de app externo (ChatGPT, Claude) é só leitura e só pelo conector (SPEC 151).
    const appExterno = recusarAppExterno(req);
    if (appExterno) return appExterno;

    if (await contaBloqueada(admin, user.id)) return jsonResponse({ error: "Acesso suspenso" }, 403, req);
    const { data: profile } = await admin.from("profiles").select("empresa_id, role").eq("id", user.id).maybeSingle();

    if (!ehAdminDaEmpresa(profile)) {
      return jsonResponse({ error: "Apenas admin da empresa pode comprar créditos de IA" }, 403, req);
    }

    // --- Rate limit por empresa (DB, atômico cross-instance) ---
    const rl = await checkDbRateLimit(admin, {
      bucket: "token_pack_create",
      key: getClientKey(req, profile.empresa_id),
      max: 10,
      windowSeconds: 3600,
    });
    if (rl.rpcError) {
      log.error("rate limit check failed — rejecting request (fail-closed)", { rpcError: rl.rpcError });
      return jsonResponse({ error: "Serviço temporariamente indisponível. Tente novamente em instantes." }, 503, req);
    }
    if (!rl.allowed) {
      return jsonResponse({ error: "Muitas tentativas. Aguarde antes de tentar novamente." }, 429, req);
    }

    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return jsonResponse({ error: "JSON inválido" }, 400, req);
    }

    const parsed = parseOr400(purchaseSchema, raw);
    if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400, req);
    const body: PurchasePayload = parsed.data;

    // --- Empresa precisa ter cobrança ativa no Sistema B (fora de escopo: isenta) ---
    const { data: sub } = await admin
      .from("pilar_subscriptions")
      .select("asaas_customer_id")
      .eq("empresa_id", profile.empresa_id)
      .maybeSingle();

    if (!sub) {
      return jsonResponse(
        {
          error:
            "Sua empresa ainda não tem cobrança ativa. Fale com o suporte para ativar antes de comprar créditos de IA.",
        },
        400,
        req
      );
    }

    // Empresa criada pelo /ultra-admin nunca passou pelo checkout pago, então
    // não tem cliente na Asaas: em 03/09 isso era 5 de 5 empresas ativas em
    // produção, ou seja, ninguém conseguia comprar pacote nenhum. Cria o
    // cliente na hora da primeira compra, com o CPF/CNPJ que já vem no
    // pagamento (cartão) ou o CNPJ cadastrado da empresa.
    let asaasCustomerId = sub.asaas_customer_id;
    if (!asaasCustomerId) {
      const { data: empresa } = await admin
        .from("empresas")
        .select("nome, cnpj, email")
        .eq("id", profile.empresa_id)
        .maybeSingle();

      // Asaas não cria cliente sem CPF/CNPJ, e PIX/boleto não pedem esse dado
      // na tela hoje. A precedência e as mensagens vivem em customer.ts, com
      // teste próprio.
      const resolucao = resolverDadosCliente({
        holder: body.credit_card_holder_info,
        empresa,
        userEmail: user.email,
      });
      if (!resolucao.ok) {
        return jsonResponse({ error: resolucao.error }, 400, req);
      }

      try {
        // Reusa o cliente que já existir com esse CPF/CNPJ (a empresa pode ter
        // sido cadastrada na Asaas por fora): criar outro duplicaria cobrança.
        const existente = await findCustomerByCpfCnpj(resolucao.dados.cpfCnpj);
        const customer =
          existente ??
          (await createCustomer({
            ...resolucao.dados,
            externalReference: profile.empresa_id,
          }));
        asaasCustomerId = customer.id;
      } catch (err) {
        log.error("falha ao criar cliente Asaas na compra de pacote", {
          empresaId: profile.empresa_id,
          error: err instanceof Error ? err.message : String(err),
        });
        return jsonResponse({ error: "Não foi possível iniciar a cobrança. Tente novamente em instantes." }, 502, req);
      }

      // Guarda pra próxima compra não criar cliente de novo. Se este UPDATE
      // falhar, a compra segue: o pior caso é um findCustomerByCpfCnpj a mais
      // na próxima, não cobrança duplicada.
      const { error: linkErr } = await admin
        .from("pilar_subscriptions")
        .update({ asaas_customer_id: asaasCustomerId })
        .eq("empresa_id", profile.empresa_id);
      if (linkErr) {
        log.error("cliente Asaas criado mas não vinculado à subscription", {
          empresaId: profile.empresa_id,
          asaasCustomerId,
          error: linkErr.message,
        });
      }
    }

    const tier = cobrancaDoTier(body.tier_id as TierId);
    const { valorCentavos, valor } = tier;

    // --- Cria a compra pendente ANTES do Asaas (mesmo padrão do checkout de
    // signup: se a chamada ao Asaas falhar no meio, já existe uma linha que o
    // webhook consegue achar por id/asaas_payment_id) ---
    const { data: purchase, error: purchaseErr } = await admin
      .from("pilar_token_pack_purchases")
      .insert({
        empresa_id: profile.empresa_id,
        user_id: user.id,
        tier_id: body.tier_id,
        quantidade_pacotes: 1,
        tokens_pacote: tier.tokens,
        valor_centavos: valorCentavos,
        billing_type: body.billing_type,
        status: "pending",
      })
      .select("id")
      .single();

    if (purchaseErr || !purchase) {
      log.error("purchase insert failed", purchaseErr, { empresa_id: profile.empresa_id });
      return jsonResponse({ error: "Erro ao iniciar compra" }, 500, req);
    }

    // --- Asaas: cobrança avulsa ---
    const remoteIp = clientIp(req) ?? undefined;

    let payment: AsaasPayment;
    try {
      payment = await createPayment({
        customer: asaasCustomerId,
        billingType: body.billing_type,
        value: valor,
        dueDate: todayISO(),
        description: tier.descricao,
        externalReference: purchase.id,
        ...(body.billing_type === "CREDIT_CARD" && body.credit_card && body.credit_card_holder_info
          ? { creditCard: body.credit_card, creditCardHolderInfo: body.credit_card_holder_info, remoteIp }
          : {}),
      });
    } catch (err) {
      log.error("asaas create payment failed", err, { purchase_id: purchase.id });
      await admin.from("pilar_token_pack_purchases").update({ status: "failed" }).eq("id", purchase.id);

      const msg = err instanceof Error ? err.message : "Erro Asaas";
      return jsonResponse({ error: `Falha ao criar cobrança: ${msg}` }, 502, req);
    }

    // --- Metadata para o front renderizar ---
    const metadata: Record<string, unknown> = {
      billing_type: body.billing_type,
      value: valor,
      payment_id: payment.id,
      invoice_url: payment.invoiceUrl ?? null,
    };

    if (body.billing_type === "PIX") {
      try {
        const qr = await getPixQrCode(payment.id);
        metadata.pix = {
          encoded_image: qr.encodedImage,
          payload: qr.payload,
          expiration_date: qr.expirationDate,
        };
      } catch (err) {
        log.warn("pix qr failed", { purchase_id: purchase.id, payment_id: payment.id, err: String(err) });
      }
    }

    if (body.billing_type === "BOLETO") {
      metadata.boleto = {
        bank_slip_url: payment.bankSlipUrl ?? null,
        identification_field: payment.identificationField ?? null,
        nosso_numero: payment.nossoNumero ?? null,
      };
    }

    const initialStatus = statusInicialDaCompra(payment.status);

    await admin
      .from("pilar_token_pack_purchases")
      .update({
        asaas_payment_id: payment.id,
        payment_metadata: metadata,
        status: initialStatus,
        paid_at: initialStatus === "paid" ? new Date().toISOString() : null,
      })
      .eq("id", purchase.id);

    return jsonResponse(
      {
        success: true,
        purchase_id: purchase.id,
        billing_type: body.billing_type,
        payment_status: initialStatus,
        tokens: tier.tokens,
        value: valor,
        metadata,
      },
      200,
      req
    );
  })
);
