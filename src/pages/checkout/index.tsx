import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { Check, ShieldCheck } from "lucide-react";
import { usePageTitle } from "@/hooks/usePageTitle";
import { monitoring } from "@/lib/monitoring";
import { analytics } from "@/lib/analytics";
import { guardarOrigemCadastro } from "@/lib/origemCadastro";
import { usePlans, capacidadeDoPlano } from "@/hooks/usePlans";
import type { BillingCycle } from "@/components/CycleToggle";
import { CheckoutShell } from "./components/CheckoutShell";
import { CheckoutForm } from "./components/CheckoutForm";
import { PixPayment } from "./components/PixPayment";
import { BoletoPayment } from "./components/BoletoPayment";
import { PaymentSuccess } from "./components/PaymentSuccess";
import { EscolhaPlano } from "./components/EscolhaPlano";
import { useCheckoutCreate, type CheckoutResponse } from "./hooks/useCheckoutCreate";
import { useCheckoutStatus } from "./hooks/useCheckoutStatus";
import { formatCurrency } from "@/lib/format";

import { ReadingRing } from "@/components/motion/ReadingRing";

const INCLUSO_EM_TODOS = [
  "Usuários ilimitados, sem cobrar por cabeça",
  "Gestão, Projetos e Obras, a plataforma inteira",
  "Portal do cliente e Pilar Campo",
  "Agentes de IA com aprovação sua",
];

export default function Checkout() {
  usePageTitle("Checkout");
  const [params, setParams] = useSearchParams();
  const planSlug = params.get("plano") ?? "";

  // O link da landing traz canal e UTMs; guarda antes de o formulário ser enviado.
  useEffect(() => {
    guardarOrigemCadastro();
  }, []);
  const cycle: BillingCycle = params.get("ciclo") === "yearly" ? "yearly" : "monthly";

  const { data: plans, isLoading: loadingPlans } = usePlans();
  const plan = useMemo(() => plans?.find((p) => p.slug === planSlug), [plans, planSlug]);

  // Mesmos itens que a landing mostra por plano: capacidade + o que todo plano inclui.
  const resumoItens = useMemo(() => (plan ? [...capacidadeDoPlano(plan), ...INCLUSO_EM_TODOS] : []), [plan]);

  const [checkoutResult, setCheckoutResult] = useState<CheckoutResponse | null>(null);
  const createCheckout = useCheckoutCreate();

  const { data: status } = useCheckoutStatus(checkoutResult?.session_token ?? null, !!checkoutResult);

  const effectiveStatus = status?.payment_status ?? checkoutResult?.payment_status ?? null;
  const inviteDispatched = status?.invite_dispatched ?? false;

  // Guard por ref: effectiveStatus continua "paid" em re-renders subsequentes,
  // sem isso a métrica dispararia de novo a cada render.
  const checkoutCompletedRef = useRef(false);
  useEffect(() => {
    if (effectiveStatus === "paid" && !checkoutCompletedRef.current) {
      checkoutCompletedRef.current = true;
      monitoring.recordMetric("checkout.completed", 1, {
        tags: { plan: planSlug, billing_type: checkoutResult?.billing_type ?? "", cycle },
      });
      analytics.track("assinatura_ativada", {
        plano: planSlug,
        billing_type: checkoutResult?.billing_type ?? null,
        ciclo: cycle,
      });
    }
  }, [effectiveStatus, planSlug, checkoutResult?.billing_type, cycle]);

  if (!planSlug) return <Navigate to="/planos" replace />;

  if (loadingPlans) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-surface-card">
        <ReadingRing size={112} />
      </div>
    );
  }

  if (!plan) return <Navigate to="/planos" replace />;

  const planValue = cycle === "yearly" ? (plan.preco_anual ?? plan.preco_mensal * 12) : plan.preco_mensal;

  const trocarPlano = (slug: string, ciclo: BillingCycle) => {
    const novos = new URLSearchParams(params);
    novos.set("plano", slug);
    novos.set("ciclo", ciclo);
    setParams(novos, { replace: true });
  };

  if (effectiveStatus === "paid") {
    return (
      <CheckoutShell backTo="/planos" logoTo="/">
        <h1 className="sr-only">Assinar a Pilar {plan.nome}</h1>
        <div className="mx-auto max-w-2xl">
          <PaymentSuccess
            email={checkoutResult?.plan && status?.email ? status.email : ""}
            planNome={plan.nome}
            valor={`${formatCurrency(planValue)} ${cycle === "yearly" ? "por ano" : "por mês"}`}
            inviteDispatched={inviteDispatched}
          />
        </div>
      </CheckoutShell>
    );
  }

  const pix =
    checkoutResult?.billing_type === "PIX" || checkoutResult?.billing_type === "PIX_AUTOMATICO"
      ? checkoutResult.metadata.pix
      : undefined;
  const boleto = checkoutResult?.billing_type === "BOLETO" ? checkoutResult.metadata.boleto : undefined;

  return (
    <CheckoutShell backTo="/planos" logoTo="/">
      <div className="grid items-start gap-10 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0">
          {checkoutResult && pix ? (
            <>
              <h1 className="sr-only">Assinar a Pilar {plan.nome}</h1>
              <PixPayment
                encodedImage={pix.encoded_image}
                payload={pix.payload}
                expirationDate={pix.expiration_date}
                value={checkoutResult.metadata.value}
                isPolling={effectiveStatus === "pending"}
                recorrente={checkoutResult.billing_type === "PIX_AUTOMATICO"}
              />
            </>
          ) : checkoutResult && boleto ? (
            <>
              <h1 className="sr-only">Assinar a Pilar {plan.nome}</h1>
              <BoletoPayment
                bankSlipUrl={boleto.bank_slip_url}
                identificationField={boleto.identification_field}
                value={checkoutResult.metadata.value}
                isPolling={effectiveStatus === "pending"}
              />
            </>
          ) : (
            <div className="space-y-10">
              <div>
                {/* O nome do plano fica só para buscador e leitor de tela: os cartões abaixo já mostram. */}
                <h1 className="text-4xl font-medium tracking-tight text-ink">
                  Assinar a Pilar <span className="sr-only">{plan.nome}</span>
                </h1>
                <p className="mt-2.5 text-base text-ink-soft">
                  O escritório inteiro num plano só. Sem cobrança por usuário e sem módulo à parte.
                </p>
              </div>
              <EscolhaPlano plans={plans ?? []} slug={plan.slug} cycle={cycle} onChange={trocarPlano} />
              <CheckoutForm
                planSlug={plan.slug}
                planNome={plan.nome}
                planValue={planValue}
                cycle={cycle}
                onSubmit={(payload) => {
                  analytics.track("checkout_iniciado", {
                    plano: plan.slug,
                    ciclo: cycle,
                    billing_type: payload.billing_type,
                  });
                  createCheckout.mutate(payload, {
                    onSuccess: (data) => setCheckoutResult(data),
                  });
                }}
                isSubmitting={createCheckout.isPending}
                errorMessage={createCheckout.error ? (createCheckout.error as Error).message : null}
              />
            </div>
          )}
        </div>

        {/* Resumo sticky */}
        <aside className="space-y-4 lg:sticky lg:top-6">
          <div className="rounded-2xl border border-border bg-paper p-6">
            <div className="mb-4 flex items-center justify-between">
              <p className="text-base font-semibold text-ink">Resumo</p>
              {!checkoutResult && (
                <a href="#plano" className="text-xs font-medium text-muted-foreground hover:text-ink">
                  Trocar plano
                </a>
              )}
            </div>

            <div className="flex items-start justify-between gap-4 border-b border-border pb-4 text-sm">
              <p className="text-ink">
                Plano {plan.nome} · {cycle === "yearly" ? "anual" : "mensal"}
              </p>
              <p className="whitespace-nowrap font-semibold text-ink">{formatCurrency(planValue)}</p>
            </div>

            <div className="flex items-baseline justify-between border-b border-border py-4">
              <span className="text-sm font-semibold text-ink">Total</span>
              <div className="text-right">
                <p className="text-2xl font-semibold tracking-tight text-ink">{formatCurrency(planValue)}</p>
                <p className="text-xs text-muted-foreground">{cycle === "yearly" ? "por ano" : "por mês"}</p>
              </div>
            </div>

            <ul className="mt-4 space-y-2.5">
              {resumoItens.map((feature) => (
                <li key={feature} className="flex items-start gap-2.5 text-xs text-ink-soft">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-positive-strong" />
                  {feature}
                </li>
              ))}
            </ul>
          </div>

          <ul className="space-y-2 px-1">
            {[
              "Pagamento processado pelo Asaas.",
              "Sem fidelidade: cancele quando quiser.",
              "Nota fiscal emitida automaticamente.",
            ].map((item) => (
              <li key={item} className="flex items-center gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                {item}
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </CheckoutShell>
  );
}
