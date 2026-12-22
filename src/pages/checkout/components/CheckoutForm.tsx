import { useState, useCallback, useRef, type FormEvent } from "react";
import { toast } from "sonner";
import { CreditCard, QrCode, FileText, Lock, ShieldCheck, Eye, EyeOff, MapPin } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format";
import { lookupCEP } from "@/lib/brasilApi";
import { detectCardBrand, formatCardNumber, formatExpiry, validateCreditCard } from "@/lib/creditCard";
import { origemDoPayload } from "@/lib/origemCadastro";
import type { BillingType, CheckoutPayload, CreditCardData, CreditCardHolderInfo } from "../hooks/useCheckoutCreate";
import type { BillingCycle } from "@/components/CycleToggle";

import { BusyMark } from "@/components/motion/BusyMark";
import { botaoAuth } from "@/components/auth/campos";
import { TituloEtapa } from "./TituloEtapa";

interface CheckoutFormProps {
  planSlug: string;
  planNome: string;
  planValue: number;
  cycle: BillingCycle;
  onSubmit: (payload: CheckoutPayload) => void;
  isSubmitting: boolean;
  errorMessage: string | null;
}

function onlyDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function validCnpj(value: string): boolean {
  const d = value.replace(/\D/g, "");
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  const calc = (digits: string, weights: number[]) =>
    digits.split("").reduce((sum, n, i) => sum + parseInt(n) * weights[i], 0);
  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, ...w1];
  const r1 = calc(d.slice(0, 12), w1) % 11;
  const r2 = calc(d.slice(0, 13), w2) % 11;
  return parseInt(d[12]) === (r1 < 2 ? 0 : 11 - r1) && parseInt(d[13]) === (r2 < 2 ? 0 : 11 - r2);
}

function validCpf(value: string): boolean {
  const d = value.replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  const sum = (digits: string, mult: number) => digits.split("").reduce((s, n, i) => s + parseInt(n) * (mult - i), 0);
  const r1 = sum(d.slice(0, 9), 10) % 11;
  const r2 = sum(d.slice(0, 10), 11) % 11;
  return parseInt(d[9]) === (r1 < 2 ? 0 : 11 - r1) && parseInt(d[10]) === (r2 < 2 ? 0 : 11 - r2);
}

/** DDD + celular (9 dígitos, começa em 9) ou fixo (8 dígitos). O Asaas recusa o cadastro fora disso. */
function validTelefone(value: string): boolean {
  return /^[1-9]{2}(9\d{8}|[2-5]\d{7})$/.test(onlyDigits(value));
}

/** Tira o +55 de número colado ou preenchido pelo navegador. DDD 55 (RS) sem o +55 fica como está. */
function semCodigoDoPais(value: string): string {
  const d = onlyDigits(value);
  const temPais =
    d.startsWith("55") &&
    (value.trim().startsWith("+") || d.length === 13 || (d.length === 12 && !validTelefone(d.slice(0, 11))));
  return temPais ? d.slice(2) : d;
}

function formatTelefone(value: string): string {
  const d = semCodigoDoPais(value).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function formatCEP(value: string): string {
  const d = onlyDigits(value).slice(0, 8);
  if (d.length > 5) return `${d.slice(0, 5)}-${d.slice(5)}`;
  return d;
}

const PAYMENT_METHODS: { value: BillingType; label: string; icon: React.ReactNode }[] = [
  { value: "CREDIT_CARD", label: "Cartão", icon: <CreditCard className="w-4 h-4" /> },
  { value: "PIX_AUTOMATICO", label: "Pix Automático", icon: <QrCode className="w-4 h-4" /> },
  { value: "BOLETO", label: "Boleto", icon: <FileText className="w-4 h-4" /> },
];

export function CheckoutForm({
  planSlug,
  planNome,
  planValue,
  cycle,
  onSubmit,
  isSubmitting,
  errorMessage,
}: CheckoutFormProps) {
  const [billingType, setBillingType] = useState<BillingType>("CREDIT_CARD");

  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [emailConfirm, setEmailConfirm] = useState("");
  const emailConfere = email.trim().toLowerCase() === emailConfirm.trim().toLowerCase();
  const [companyName, setCompanyName] = useState("");
  const [cpfCnpj, setCpfCnpj] = useState("");
  const [telefone, setTelefone] = useState("");

  const [ccHolder, setCcHolder] = useState("");
  const [ccNumber, setCcNumber] = useState("");
  const [ccExpiry, setCcExpiry] = useState("");
  const [ccCcv, setCcCcv] = useState("");
  const [holderPostalCode, setHolderPostalCode] = useState("");
  const [holderAddressNumber, setHolderAddressNumber] = useState("");
  const [cepAddress, setCepAddress] = useState<{
    logradouro: string;
    bairro: string;
    cidade: string;
    uf: string;
  } | null>(null);
  const [isFetchingCep, setIsFetchingCep] = useState(false);
  const cepLookupRef = useRef<string | null>(null);

  const [showCcv, setShowCcv] = useState(false);
  const cardBrand = detectCardBrand(ccNumber);

  const fetchCep = useCallback(async (cep: string) => {
    const digits = onlyDigits(cep);
    // Sem esta guarda, cada correção de dígito que ainda somava 8 (ex.: apagar e
    // redigitar) disparava uma busca nova em paralelo à anterior; respostas fora de
    // ordem faziam o spinner e o endereço "piscarem" entre dois resultados.
    if (digits.length !== 8 || digits === cepLookupRef.current) return;
    cepLookupRef.current = digits;
    setIsFetchingCep(true);
    try {
      const end = await lookupCEP(digits);
      if (cepLookupRef.current !== digits) return;
      if (!end) {
        toast.error("CEP não encontrado");
        return;
      }
      setCepAddress({ logradouro: end.street, bairro: end.neighborhood, cidade: end.city, uf: end.state });
    } finally {
      if (cepLookupRef.current === digits) setIsFetchingCep(false);
    }
  }, []);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!emailConfere) {
      toast.error("Os e-mails não são iguais", { description: "O acesso ao Pilar chega nesse endereço." });
      return;
    }

    const digits = onlyDigits(cpfCnpj);
    const cpfCnpjValid = digits.length === 11 ? validCpf(digits) : digits.length === 14 ? validCnpj(digits) : false;
    if (!cpfCnpjValid) {
      toast.error("CPF/CNPJ inválido", { description: "Verifique o número informado." });
      return;
    }

    if (!validTelefone(telefone)) {
      toast.error("Telefone inválido", { description: "Informe o DDD e o número, sem o +55." });
      return;
    }

    const payload: CheckoutPayload = {
      nome: nome.trim(),
      email: email.trim().toLowerCase(),
      company_name: companyName.trim(),
      cpf_cnpj: onlyDigits(cpfCnpj),
      telefone: onlyDigits(telefone),
      plan_slug: planSlug,
      billing_cycle: cycle,
      billing_type: billingType,
      ...origemDoPayload(),
    };

    if (billingType === "CREDIT_CARD") {
      const expiryDigits = onlyDigits(ccExpiry);
      const cardDigits = onlyDigits(ccNumber);

      // Validação local do cartão (ACH-AUTH-08): Luhn + comprimento + validade futura.
      const validation = validateCreditCard(ccNumber, ccExpiry);
      if (!validation.ok) {
        toast.error(validation.error ?? "Cartão inválido");
        return;
      }

      const card: CreditCardData = {
        holderName: ccHolder.trim(),
        number: cardDigits,
        expiryMonth: expiryDigits.slice(0, 2),
        expiryYear: `20${expiryDigits.slice(2, 4)}`,
        ccv: ccCcv.trim(),
      };

      const holder: CreditCardHolderInfo = {
        name: nome.trim(),
        email: email.trim().toLowerCase(),
        cpfCnpj: onlyDigits(cpfCnpj),
        postalCode: onlyDigits(holderPostalCode),
        addressNumber: holderAddressNumber.trim(),
        phone: telefone ? onlyDigits(telefone) : undefined,
      };

      payload.credit_card = card;
      payload.credit_card_holder_info = holder;
    }

    onSubmit(payload);
  };

  return (
    <form
      onSubmit={handleSubmit}
      // Campos com a mesma altura e o mesmo arredondamento das telas de entrada.
      className="space-y-10 [&_input]:h-12 [&_input]:rounded-md [&_input]:pl-4 [&_input]:text-[15px]"
    >
      {/* Dados pessoais */}
      <section className="space-y-5">
        <div>
          <TituloEtapa numero={2}>Dados para a nota fiscal</TituloEtapa>
          <p className="mt-1.5 text-sm text-muted-foreground">Use o CPF/CNPJ que vai constar na nota fiscal.</p>
        </div>

        <div className="space-y-3 rounded-2xl border border-border bg-paper p-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">E-mail de acesso</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              placeholder="voce@escritorio.com.br"
            />
            <p className="text-xs text-ink-muted">
              O link para criar sua senha e entrar no Pilar chega neste e-mail. Confira antes de pagar.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="emailConfirm">Confirme o e-mail</Label>
            <Input
              id="emailConfirm"
              type="email"
              value={emailConfirm}
              onChange={(e) => setEmailConfirm(e.target.value)}
              onPaste={(e) => e.preventDefault()}
              required
              autoComplete="off"
              aria-invalid={emailConfirm.length > 0 && !emailConfere}
            />
            {emailConfirm.length > 0 && !emailConfere && (
              <p className="text-xs text-danger-mid">Os e-mails não são iguais.</p>
            )}
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="nome">Nome completo</Label>
            <Input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} required autoComplete="name" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cpfCnpj">CPF ou CNPJ</Label>
            <Input
              id="cpfCnpj"
              value={cpfCnpj}
              onChange={(e) => setCpfCnpj(e.target.value)}
              required
              inputMode="numeric"
              placeholder="000.000.000-00"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="telefone">Telefone</Label>
            <Input
              id="telefone"
              value={telefone}
              onChange={(e) => setTelefone(formatTelefone(e.target.value))}
              inputMode="tel"
              placeholder="(11) 99999-9999"
              required
            />
          </div>
          <div className="md:col-span-2 space-y-1.5">
            <Label htmlFor="companyName">Nome do escritório</Label>
            <Input
              id="companyName"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              required
              placeholder="Ex: Arquitetura Silva"
            />
            <p className="text-xs text-ink-disabled">Pode mudar depois nas configurações.</p>
          </div>
        </div>
      </section>

      {/* Método de pagamento */}
      <section className="space-y-4">
        <div>
          <TituloEtapa numero={3}>Pagamento</TituloEtapa>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {formatCurrency(planValue)}, plano {planNome} {cycle === "yearly" ? "anual" : "mensal"}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {PAYMENT_METHODS.map(({ value, label, icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => setBillingType(value)}
              className={cn(
                "flex items-center justify-center gap-2 rounded-control border px-3 py-3 text-sm font-medium transition-colors",
                billingType === value
                  ? "border-ink bg-brand-soft text-ink"
                  : "border-border text-ink-muted hover:border-ink/30"
              )}
            >
              {icon}
              {label}
            </button>
          ))}
        </div>

        {billingType === "CREDIT_CARD" && (
          <div className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <Label htmlFor="ccHolder">Nome impresso no cartão</Label>
              <Input
                id="ccHolder"
                value={ccHolder}
                onChange={(e) => setCcHolder(e.target.value)}
                required
                autoComplete="cc-name"
                placeholder="Ex: Ricardo A. Silva"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ccNumber" className="flex items-center justify-between">
                Número do cartão
                {cardBrand && <span className="text-[11px] font-medium text-ink-disabled">{cardBrand}</span>}
              </Label>
              <Input
                id="ccNumber"
                value={ccNumber}
                onChange={(e) => setCcNumber(formatCardNumber(e.target.value))}
                required
                inputMode="numeric"
                maxLength={19}
                autoComplete="cc-number"
                placeholder="0000 0000 0000 0000"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="ccExpiry">Validade</Label>
                <Input
                  id="ccExpiry"
                  value={ccExpiry}
                  onChange={(e) => setCcExpiry(formatExpiry(e.target.value))}
                  required
                  maxLength={5}
                  placeholder="MM/AA"
                  inputMode="numeric"
                  autoComplete="cc-exp"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ccCcv">CVV</Label>
                <div className="relative">
                  <Input
                    id="ccCcv"
                    type={showCcv ? "text" : "password"}
                    value={ccCcv}
                    onChange={(e) => setCcCcv(onlyDigits(e.target.value))}
                    required
                    maxLength={4}
                    inputMode="numeric"
                    autoComplete="cc-csc"
                    placeholder="•••"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCcv((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-disabled hover:text-ink-muted transition-colors"
                    tabIndex={-1}
                    aria-label={showCcv ? "Ocultar CVV" : "Mostrar CVV"}
                  >
                    {showCcv ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-1 border-t border-border">
              <p className="text-xs text-ink-muted mb-3">Endereço de cobrança do titular</p>
              <div className="grid grid-cols-[1fr_110px] gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="holderPostalCode">CEP</Label>
                  <div className="relative">
                    <Input
                      id="holderPostalCode"
                      value={holderPostalCode}
                      onChange={(e) => {
                        const formatted = formatCEP(e.target.value);
                        setHolderPostalCode(formatted);
                        if (onlyDigits(formatted).length === 8) fetchCep(formatted);
                      }}
                      required
                      inputMode="numeric"
                      maxLength={9}
                      placeholder="00000-000"
                      className={isFetchingCep ? "pr-8" : ""}
                    />
                    {isFetchingCep && (
                      <BusyMark className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-ink-disabled" />
                    )}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="holderAddressNumber">Número</Label>
                  <Input
                    id="holderAddressNumber"
                    value={holderAddressNumber}
                    onChange={(e) => setHolderAddressNumber(e.target.value)}
                    required
                    placeholder="123"
                  />
                </div>
              </div>

              {cepAddress && (
                <div className="mt-3 flex items-start gap-2 px-3 py-2.5 bg-muted border border-border rounded-lg text-xs text-ink-muted">
                  <MapPin className="w-3.5 h-3.5 text-foreground shrink-0 mt-0.5" />
                  <span>
                    {cepAddress.logradouro && `${cepAddress.logradouro}, `}
                    {cepAddress.bairro && `${cepAddress.bairro}, `}
                    {cepAddress.cidade}/{cepAddress.uf}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {billingType === "PIX_AUTOMATICO" && (
          <div className="rounded-xl border border-border bg-muted p-4 text-sm text-ink-muted space-y-1">
            <p className="font-medium text-ink">Como funciona</p>
            <p>
              Você paga o QR Code uma vez e autoriza no app do banco. Nos meses seguintes o banco debita sozinho, sem
              boleto nem cartão. Liberação automática em segundos.
            </p>
          </div>
        )}

        {billingType === "BOLETO" && (
          <div className="rounded-xl border border-border bg-muted p-4 text-sm text-ink-muted space-y-1">
            <p className="font-medium text-ink">Como funciona</p>
            <p>Após confirmar, você recebe a linha digitável e o link do PDF. Liberação em 1 a 3 dias úteis.</p>
          </div>
        )}
      </section>

      {errorMessage && (
        <div className="text-sm text-danger-strong bg-danger-soft border border-danger-mid-border rounded-lg p-3">
          {errorMessage}
        </div>
      )}

      <div className="space-y-3">
        <Button type="submit" variant="brand" disabled={isSubmitting} className={botaoAuth}>
          {isSubmitting ? (
            <>
              <BusyMark className="w-4 h-4 mr-2" /> Processando...
            </>
          ) : (
            <>
              <Lock className="w-4 h-4 mr-2" /> Pagar {formatCurrency(planValue)}
            </>
          )}
        </Button>

        <div className="flex items-center justify-center gap-1.5 text-xs text-ink-disabled">
          <ShieldCheck className="w-3.5 h-3.5 text-ink-disabled" />
          Pagamento 100% seguro · Criptografia SSL
        </div>
      </div>
    </form>
  );
}
