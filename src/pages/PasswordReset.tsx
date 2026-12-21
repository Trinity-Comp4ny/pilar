import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Check, HelpCircle, KeyRound, ShieldCheck } from "lucide-react";
import { usePageTitle } from "@/hooks/usePageTitle";
import { translateAuthError } from "@/lib/authErrors";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { MfaHelpModal } from "@/components/MfaHelpModal";
import { useMfa } from "@/hooks/useMfa";
import { passwordChecks } from "@/lib/passwordPolicy";
import { PasswordStrengthIndicator } from "@/components/PasswordStrengthIndicator";
import { passwordResetSchema, passwordResetDefaultValues, type PasswordResetFormData } from "@/schemas";
import { AuthShell } from "@/components/auth/AuthShell";
import { SenhaInput, TituloAuth, botaoAuth, VoltarAuth } from "@/components/auth/campos";

import { BusyMark } from "@/components/motion/BusyMark";

type Step = "loading" | "mfa" | "password" | "expired";

export default function PasswordReset() {
  usePageTitle("Redefinir senha");
  const navigate = useNavigate();
  const { recoverWithBackupCode } = useMfa();

  const [step, setStep] = useState<Step>("loading");
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [backupMode, setBackupMode] = useState(false);
  const [backupCode, setBackupCode] = useState("");
  const [backupSubmitting, setBackupSubmitting] = useState(false);

  const form = useForm<PasswordResetFormData>({
    resolver: zodResolver(passwordResetSchema),
    mode: "onChange",
    defaultValues: passwordResetDefaultValues,
  });

  const password = form.watch("password");

  useEffect(() => {
    let timeoutId: number | undefined;

    const checkSession = async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return false;

      const { data: factorsData } = await supabase.auth.mfa.listFactors();
      const verified = factorsData?.totp?.find((f) => f.status === "verified");

      if (verified) {
        setMfaFactorId(verified.id);
        setStep("mfa");
      } else {
        setStep("password");
      }
      return true;
    };

    const { data: subscription } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") {
        checkSession();
      }
    });

    checkSession().then((ready) => {
      if (ready) return;
      // 8s (era 3s): hidratação lenta da sessão com link válido marcava
      // "expirado" cedo demais. O onAuthStateChange acima ainda recupera se o
      // evento chegar antes. ACH-AUTH-06.
      timeoutId = window.setTimeout(() => {
        checkSession().then((readyNow) => {
          if (!readyNow) setStep("expired");
        });
      }, 8000);
    });

    return () => {
      subscription.subscription.unsubscribe();
      if (timeoutId) window.clearTimeout(timeoutId);
    };
  }, []);

  const handleVerifyMfa = async (code: string) => {
    if (!mfaFactorId || !/^\d{6}$/.test(code)) return;
    setSubmitting(true);
    try {
      const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({ factorId: mfaFactorId });
      if (chErr || !challenge) throw chErr ?? new Error("Falha no challenge");
      const { error: vErr } = await supabase.auth.mfa.verify({
        factorId: mfaFactorId,
        challengeId: challenge.id,
        code,
      });
      if (vErr) throw vErr;
      setStep("password");
      setMfaCode("");
    } catch (err) {
      toast.error("Código inválido", { description: translateAuthError(err) });
      setMfaCode("");
    } finally {
      setSubmitting(false);
    }
  };

  const handleMfaChange = (value: string) => {
    setMfaCode(value);
    if (value.length === 6) handleVerifyMfa(value);
  };

  const handleBackupCode = async () => {
    const normalized = backupCode.trim().toUpperCase().replace(/\s/g, "");
    if (!normalized) {
      toast.error("Informe o código de recuperação");
      return;
    }
    setBackupSubmitting(true);
    try {
      const valid = await recoverWithBackupCode(normalized);
      if (!valid) {
        toast.error("Código inválido ou já utilizado");
        return;
      }
      // O 2FA foi desligado no servidor: segue direto para a nova senha.
      toast.success("Autenticação em dois fatores desativada", {
        description: "Defina a nova senha. Depois, ative o 2FA de novo em Configurações > Segurança.",
      });
      setBackupMode(false);
      setStep("password");
    } catch (err) {
      toast.error("Erro ao validar código", { description: translateAuthError(err) });
    } finally {
      setBackupSubmitting(false);
    }
  };

  const requirements = passwordChecks(password ?? "");

  const handleUpdatePassword = async (values: PasswordResetFormData) => {
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: values.password });
      if (error) throw error;
      await supabase.auth.signOut();
      toast.success("Senha alterada!", { description: "Faça login com a nova senha." });
      navigate("/login");
    } catch (err) {
      toast.error("Erro ao alterar senha", { description: translateAuthError(err) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell titulo="Senha nova, mesma base." texto="Depois de salvar, é só entrar de novo.">
      {step === "loading" && (
        <div className="flex flex-col items-center gap-3 py-8">
          <BusyMark className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-ink-soft">Validando link de recuperação...</p>
        </div>
      )}

      {step === "expired" && (
        <div className="flex flex-col items-center gap-4 py-6 text-center">
          <p className="text-xl font-semibold text-ink">Link expirado</p>
          <p className="text-sm text-ink-soft">O link de recuperação é válido por tempo limitado. Solicite um novo.</p>
          <Button variant="brand" className={botaoAuth} onClick={() => navigate("/forgot-password")}>
            Solicitar novo link
          </Button>
        </div>
      )}

      {step === "mfa" && backupMode && (
        <div className="space-y-8">
          <div className="text-center space-y-2">
            <div className="flex justify-center mb-4">
              <div className="p-3 rounded-2xl bg-warning-soft border border-warning-mid-border">
                <KeyRound className="h-8 w-8 text-warning-mid" />
              </div>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink">Código de recuperação</h1>
            <p className="text-sm text-ink-soft leading-relaxed">
              Digite um dos códigos de recuperação gerados durante o setup do MFA.
              <br />
              <span className="text-ink/40 text-xs">O código será invalidado após o uso.</span>
            </p>
          </div>

          <div className="space-y-4">
            <Input
              value={backupCode}
              onChange={(e) => setBackupCode(e.target.value)}
              placeholder="XXXX-XXXX"
              className="text-center font-mono text-lg tracking-widest h-12"
              disabled={backupSubmitting}
              onKeyDown={(e) => e.key === "Enter" && handleBackupCode()}
              autoFocus
            />

            <Button
              onClick={handleBackupCode}
              variant="default"
              className="w-full h-11 bg-fill-warning hover:bg-fill-warning/90 text-fill-warning-foreground font-medium"
              disabled={backupSubmitting || !backupCode.trim()}
            >
              {backupSubmitting ? <BusyMark className="h-4 w-4 mr-2" /> : null}
              Usar código de recuperação
            </Button>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setBackupMode(false);
                  setBackupCode("");
                }}
                className="text-xs text-ink-soft hover:text-ink transition-colors underline"
              >
                Voltar para autenticador
              </button>
            </div>
          </div>
        </div>
      )}

      {step === "mfa" && !backupMode && (
        <div className="space-y-8">
          <MfaHelpModal open={helpOpen} onOpenChange={setHelpOpen} />

          <div className="text-center space-y-2">
            <div className="flex justify-center mb-4">
              <div className="p-3 rounded-2xl bg-brand/10 border border-brand/20">
                <ShieldCheck className="h-8 w-8 text-ink" />
              </div>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink">Verificação em dois fatores</h1>
            <p className="text-sm text-ink-soft leading-relaxed">
              Digite o código do seu app autenticador
              <br />
              <span className="text-ink/40 text-xs">(Google Authenticator, Authy, 1Password)</span>
            </p>
          </div>

          <div className="flex justify-center">
            <InputOTP maxLength={6} value={mfaCode} onChange={handleMfaChange} autoFocus disabled={submitting}>
              <InputOTPGroup className="gap-2">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <InputOTPSlot
                    key={i}
                    index={i}
                    className="h-14! w-11! text-xl! font-semibold! rounded-xl! border! border-paper-border! bg-paper-alt text-ink transition-all"
                  />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </div>

          <Button
            onClick={() => handleVerifyMfa(mfaCode)}
            variant="brand"
            className={botaoAuth}
            disabled={submitting || mfaCode.length !== 6}
          >
            {submitting ? <BusyMark className="h-4 w-4 mr-2" /> : null}
            Verificar
          </Button>

          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink hover:text-ink/70 transition-colors border border-paper-border hover:border-ink/30 bg-paper-alt hover:bg-paper-border px-3 py-1.5 rounded-control"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Como usar o app autenticador?
            </button>
            <button
              type="button"
              onClick={() => setBackupMode(true)}
              className="inline-flex items-center gap-1.5 text-xs text-ink-soft hover:text-ink transition-colors"
            >
              <KeyRound className="h-3 w-3" />
              Não tenho acesso ao autenticador
            </button>
          </div>
        </div>
      )}

      {step === "password" && (
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleUpdatePassword)} className="space-y-5">
            <TituloAuth titulo="Nova senha">Defina uma senha forte para sua conta.</TituloAuth>

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem className="space-y-2">
                  <FormLabel className="text-ink-soft">Nova senha</FormLabel>
                  <FormControl>
                    <SenhaInput {...field} autoComplete="new-password" placeholder="••••••••••••" autoFocus />
                  </FormControl>
                  {/* R34: medidor de força junto da checklist de requisitos. */}
                  {password && <PasswordStrengthIndicator password={password} />}
                  <ul className="grid grid-cols-1 gap-x-6 gap-y-2 pt-1 sm:grid-cols-2">
                    {requirements.map(({ label, ok }) => (
                      <li key={label} className="flex items-center gap-2">
                        <Check
                          className={`w-3.5 h-3.5 shrink-0 transition-all duration-200 ${ok ? "text-positive-strong" : "text-ink/20"}`}
                          strokeWidth={2.5}
                        />
                        <span
                          className={`text-xs transition-colors duration-200 ${ok ? "text-positive-strong font-medium" : "text-ink-soft"}`}
                        >
                          {label}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem className="space-y-2">
                  <FormLabel className="text-ink-soft">Confirmar senha</FormLabel>
                  <FormControl>
                    <SenhaInput {...field} autoComplete="new-password" placeholder="••••••••••••" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button
              type="submit"
              variant="brand"
              className={botaoAuth}
              disabled={submitting || !form.formState.isValid}
            >
              {submitting ? <BusyMark className="h-4 w-4 mr-2" /> : null}
              Salvar nova senha
            </Button>
          </form>
        </Form>
      )}
      <VoltarAuth to="/login">Voltar para o login</VoltarAuth>
    </AuthShell>
  );
}
