import { useEffect, useRef, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { HelpCircle, AlertCircle, RefreshCw } from "lucide-react";
import { IconeCopiar } from "@/components/motion/IconeCopiar";
import { useMfa, type MfaEnrollResult } from "@/hooks/useMfa";
import { useAuth } from "@/contexts/AuthContext";
import { translateAuthError } from "@/lib/authErrors";
import { MfaHelpModal } from "@/components/MfaHelpModal";
import { MfaBackupCodes } from "@/components/MfaBackupCodes";
import { usePageTitle } from "@/hooks/usePageTitle";
import { supabase } from "@/integrations/supabase/client";
import { PageLoader } from "@/components/motion/PageLoader";
import { AuthShell } from "@/components/auth/AuthShell";
import { TituloAuth, VoltarAuth, botaoAuth, linkDiscreto } from "@/components/auth/campos";
import { EtapasProgress } from "@/components/onboarding/EtapasProgress";
import { cn } from "@/lib/utils";

const ETAPAS = ["Instalar o app", "Abrir o app", "Escanear", "Confirmar", "Guardar os códigos"];

/** O pilar vai se montando com os passos e fica completo quando as duas etapas estão ligadas. */
const PILAR_NO_PASSO = { 1: 1, 2: 1, 3: 2, 4: 3, 5: undefined } as const;

const APPS = [
  { name: "Google Authenticator", hint: "Android e iOS" },
  { name: "Authy", hint: "Android, iOS e computador" },
  { name: "1Password", hint: "Se você já usa" },
];

// ─── OTP Input ────────────────────────────────────────────────────────────────

function OtpInput({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");
  const focus = (i: number) => refs.current[i]?.focus();

  const handleChange = (i: number, raw: string) => {
    const digit = raw.replace(/\D/g, "").slice(-1);
    const next = digits
      .map((d, idx) => (idx === i ? digit : d))
      .join("")
      .replace(/ /g, "");
    onChange(next);
    if (digit && i < 5) focus(i + 1);
  };

  const handleKeyDown = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      if (digits[i]) {
        const cleared = value.split("");
        cleared[i] = "";
        onChange(cleared.join("").trimEnd());
      } else if (i > 0) {
        focus(i - 1);
        const cleared = value.split("");
        cleared[i - 1] = "";
        onChange(cleared.join("").trimEnd());
      }
    } else if (e.key === "ArrowLeft" && i > 0) focus(i - 1);
    else if (e.key === "ArrowRight" && i < 5) focus(i + 1);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    onChange(pasted);
    focus(Math.min(pasted.length, 5));
  };

  return (
    <div className="flex gap-2">
      {Array.from({ length: 6 }).map((_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          value={value[i] ?? ""}
          disabled={disabled}
          onChange={(e) => handleChange(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.target.select()}
          className="h-14 w-full min-w-0 max-w-14 text-center text-xl font-semibold border border-border rounded-md bg-surface-card focus:outline-hidden focus:ring-2 focus:ring-brand/40 focus:border-brand disabled:opacity-50 transition-colors text-ink"
        />
      ))}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

/**
 * Chave antiga: o segredo TOTP e o QR ficavam no sessionStorage até a
 * confirmação, legíveis por qualquer script na origem. Hoje o enrollment vive
 * só em memória; a chave é apagada na entrada para não sobrar segredo de
 * versões anteriores.
 */
const LEGACY_SESSION_KEY = "mfa_setup_enrollment";

function clearLegacyEnrollment() {
  try {
    sessionStorage.removeItem(LEGACY_SESSION_KEY);
  } catch {
    // Storage bloqueado (modo privado restrito): não há o que limpar.
  }
}

export default function MfaSetupPage() {
  usePageTitle("Configurar autenticação de dois fatores");

  const navigate = useNavigate();
  const { signOut, refreshMfaLevel } = useAuth();
  const { enrollTotp, resetAllFactors, verifyTotp } = useMfa();

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [enrollment, setEnrollment] = useState<MfaEnrollResult | null>(null);
  const [starting, setStarting] = useState(true);
  const [startError, setStartError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const hasSubmitted = useRef(false);

  const startEnrollment = useCallback(
    async (force = false) => {
      setStarting(true);
      setStartError(null);
      setEnrollment(null);
      try {
        const { data: factorsData } = await supabase.auth.mfa.listFactors();
        const alreadyVerified = factorsData?.totp?.some((f) => f.status === "verified");
        if (alreadyVerified && !force) {
          navigate("/inicio", { replace: true });
          return;
        }
        // Sem nada verificado, o que existir é sobra de um setup não concluído (ex.:
        // recarregou a página): o segredo dele não foi guardado, então sai antes do
        // enroll novo. No "recomeçar" (force) sai tudo.
        await resetAllFactors();
        const result = await enrollTotp("Authenticator");
        setEnrollment(result);
      } catch (err) {
        setStartError(translateAuthError(err));
      } finally {
        setStarting(false);
      }
    },
    [resetAllFactors, enrollTotp, navigate]
  );

  useEffect(() => {
    clearLegacyEnrollment();
    startEnrollment();
  }, []);

  const handleVerify = useCallback(
    async (otp: string) => {
      if (!enrollment || submitting || hasSubmitted.current || otp.length !== 6) return;
      hasSubmitted.current = true;
      setSubmitting(true);
      try {
        await verifyTotp(enrollment.factorId, otp);
        await refreshMfaLevel();
        toast.success("MFA configurado com sucesso");
        // Passo 5: exibir códigos de recuperação ANTES de liberar o app.
        // Sem isto, quem perde o autenticador fica trancado para sempre.
        setStep(5);
      } catch (err) {
        toast.error("Código inválido", { description: translateAuthError(err) });
        setCode("");
        hasSubmitted.current = false;
      } finally {
        setSubmitting(false);
      }
    },
    [enrollment, submitting, verifyTotp, refreshMfaLevel, navigate]
  );

  const handleCodeChange = (v: string) => {
    setCode(v);
    if (v.length === 6) handleVerify(v);
  };

  const handleCopy = async () => {
    if (!enrollment) return;
    try {
      await navigator.clipboard.writeText(enrollment.secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Não foi possível copiar");
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate("/", { replace: true });
  };

  return (
    <AuthShell
      titulo="Mais uma camada de segurança."
      texto="Com duas etapas, a senha sozinha não abre a sua conta."
      passo={PILAR_NO_PASSO[step]}
    >
      <EtapasProgress etapa={step} rotulos={ETAPAS} nome="Passos da verificação em duas etapas" className="mb-8" />

      {step === 1 && (
        <>
          <TituloAuth titulo="Instale o app autenticador">
            Escolha qualquer um dos apps abaixo e instale no seu celular. Todos funcionam da mesma forma.
          </TituloAuth>
          <ul className="mb-6 space-y-3">
            {APPS.map((app) => (
              <li key={app.name} className="rounded-lg border border-border px-4 py-3">
                <p className="text-[15px] font-medium text-ink">{app.name}</p>
                <p className="text-[13px] text-muted-foreground">{app.hint}</p>
              </li>
            ))}
          </ul>
          <Button variant="brand" className={botaoAuth} onClick={() => setStep(2)}>
            Já tenho o app instalado
          </Button>
          <VoltarAuth onClick={() => void handleLogout()}>Sair</VoltarAuth>
        </>
      )}

      {step === 2 && (
        <>
          <TituloAuth titulo="Abra o app no celular">Deixe pronto para escanear o QR Code.</TituloAuth>
          <ol className="mb-4 space-y-3 rounded-lg border border-border p-4 text-[15px] text-ink-soft">
            {[
              <>Abra o app autenticador</>,
              <>
                Toque no botão <strong className="font-medium text-ink">+</strong> ou "Adicionar conta"
              </>,
              <>
                Selecione <strong className="font-medium text-ink">"Escanear QR Code"</strong>
              </>,
            ].map((instrucao, i) => (
              <li key={i} className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-ink"
                >
                  {i + 1}
                </span>
                <span>{instrucao}</span>
              </li>
            ))}
          </ol>
          <div className="mb-6 flex items-start gap-3 rounded-lg border border-danger-mid-border bg-danger-soft px-4 py-3">
            <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-danger-mid" />
            <p className="text-[13px] text-danger-strong">
              <strong>Não abra a câmera padrão do celular.</strong> O QR Code só funciona dentro do app autenticador.
            </p>
          </div>
          <Button variant="brand" className={botaoAuth} onClick={() => setStep(3)}>
            Estou com o app pronto para escanear
          </Button>
          <VoltarAuth onClick={() => setStep(1)}>Voltar</VoltarAuth>
        </>
      )}

      {step === 3 && (
        <>
          <TituloAuth titulo="Escaneie o QR Code">Aponte o app autenticador para o código abaixo.</TituloAuth>

          {starting && <PageLoader label="Gerando o QR Code" />}

          {!starting && startError && (
            <div role="alert" className="space-y-4 rounded-lg border border-danger-mid-border bg-danger-soft p-4">
              <p className="text-sm text-danger-strong">{startError}</p>
              <Button variant="outline" size="sm" onClick={() => startEnrollment(true)}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Tentar novamente
              </Button>
            </div>
          )}

          {!starting && enrollment && (
            <>
              {/* Fundo branco fixo: o leitor do app precisa do contraste. */}
              <div className="mb-4 flex justify-center rounded-lg border border-border bg-white p-6">
                <img src={enrollment.qrCode} alt="QR Code MFA" className="h-44 w-44" />
              </div>
              <p className="mb-2 text-[13px] text-muted-foreground">Prefere digitar? Cole esta chave no app:</p>
              <div className="mb-6 flex items-center gap-2">
                <code className="flex min-h-11 flex-1 select-all items-center break-all rounded-md border border-border bg-paper px-3 py-1.5 font-mono text-[13px] text-ink">
                  {enrollment.secret}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-11 w-11 shrink-0"
                  onClick={handleCopy}
                  aria-label={copied ? "Copiado" : "Copiar chave"}
                >
                  <IconeCopiar copiado={copied} className="h-4 w-4" />
                </Button>
              </div>
              <Button variant="brand" className={botaoAuth} onClick={() => setStep(4)}>
                Escaneei o QR Code
              </Button>
            </>
          )}
          <VoltarAuth onClick={() => setStep(2)}>Voltar</VoltarAuth>
        </>
      )}

      {step === 4 && enrollment && (
        <>
          <TituloAuth titulo="Confirme o código">Digite os 6 números que aparecem no app agora.</TituloAuth>
          <OtpInput value={code} onChange={handleCodeChange} disabled={submitting} />
          <Button
            variant="brand"
            className={cn(botaoAuth, "mt-6")}
            onClick={() => handleVerify(code)}
            disabled={code.length < 6 || submitting}
            loading={submitting}
          >
            Confirmar e acessar
          </Button>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className={cn(linkDiscreto, "mt-5 inline-flex items-center gap-1.5 self-center text-sm")}
          >
            <HelpCircle aria-hidden="true" className="h-4 w-4" />
            Precisa de ajuda?
          </button>
          <VoltarAuth onClick={() => setStep(3)}>Voltar para o QR Code</VoltarAuth>
        </>
      )}

      {step === 5 && (
        <>
          <TituloAuth titulo="Salve seus códigos">
            Se você perder o acesso ao autenticador, estes códigos são a{" "}
            <strong className="font-medium text-ink">única forma</strong> de entrar. Gere agora e guarde num lugar
            seguro.
          </TituloAuth>
          <MfaBackupCodes />
          <Button
            variant="brand"
            className={cn(botaoAuth, "mt-6")}
            onClick={() => navigate("/inicio", { replace: true })}
          >
            Já salvei, acessar a Pilar
          </Button>
          <VoltarAuth onClick={() => void handleLogout()}>Sair</VoltarAuth>
        </>
      )}

      <MfaHelpModal open={helpOpen} onOpenChange={setHelpOpen} />
    </AuthShell>
  );
}
