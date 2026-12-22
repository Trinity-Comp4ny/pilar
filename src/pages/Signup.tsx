import { useEffect, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Mail, UserCheck } from "lucide-react";
import { usePageTitle } from "@/hooks/usePageTitle";
import { PasswordStrengthIndicator } from "@/components/PasswordStrengthIndicator";
import { PasswordRequirements } from "@/components/PasswordRequirements";
import { GoogleButton } from "@/components/GoogleButton";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { env } from "@/lib/env";
import { signupSchema, signupDefaultValues, type SignupFormData } from "@/schemas";
import { translateAuthError } from "@/lib/authErrors";
import { analytics } from "@/lib/analytics";
import { AvisoMedicaoUso } from "@/components/AvisoMedicaoUso";
import { TERMS_VERSION, PRIVACY_VERSION } from "@/lib/legalVersions";
import { AuthShell } from "@/components/auth/AuthShell";
import { Divisor, SenhaInput, TituloAuth, botaoAuth, campoAuth, linkAuth } from "@/components/auth/campos";
import { guardarOrigemCadastro, lerOrigemCadastro } from "@/lib/origemCadastro";
import { emailJaTemConta } from "@/lib/signupResultado";

import { BusyMark } from "@/components/motion/BusyMark";

export default function Signup() {
  usePageTitle("Criar conta");
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [passo, setPasso] = useState<1 | 2>(1);
  const [resultado, setResultado] = useState<"enviado" | "ja_existe" | null>(null);
  const [reenviando, setReenviando] = useState(false);
  // Anti-abuso do cadastro aberto (spam de tenants): captcha só é exigido quando há
  // site key configurada. Sem ela (ex.: ambiente sem Turnstile), o cadastro segue.
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const captchaRequerido = Boolean(env.VITE_TURNSTILE_SITE_KEY);

  const form = useForm<SignupFormData>({
    resolver: zodResolver(signupSchema),
    mode: "onChange",
    defaultValues: signupDefaultValues,
  });

  const password = form.watch("password");
  const termsAccepted = form.watch("termsAccepted");

  useEffect(() => {
    const checkUser = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session) navigate("/inicio");
    };
    checkUser();
  }, [navigate]);

  useEffect(() => {
    guardarOrigemCadastro();
  }, []);

  const handleSignup = async (values: SignupFormData) => {
    setIsLoading(true);

    const { data, error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        data: {
          nome: values.nome.trim(),
          telefone: values.telefone.trim(),
          company_name: values.companyName.trim(),
          terms_accepted: values.termsAccepted,
          terms_version: TERMS_VERSION,
          privacy_version: PRIVACY_VERSION,
          origem: lerOrigemCadastro(),
        },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        ...(captchaToken ? { captchaToken } : {}),
      },
    });

    if (error) {
      analytics.track("cadastro_erro", { campo: "envio" });
      toast.error("Erro ao criar conta", { description: translateAuthError(error) });
      setIsLoading(false);
      return;
    }

    if (emailJaTemConta(data.user)) {
      analytics.track("signup_email_ja_cadastrado", {});
      setResultado("ja_existe");
      setIsLoading(false);
      return;
    }

    analytics.track("signup_completed", { method: "email" });
    setResultado("enviado");
    setIsLoading(false);
  };

  const handleReenviar = async () => {
    setReenviando(true);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: form.getValues("email"),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setReenviando(false);
    if (error) {
      toast.error("Não foi possível reenviar", { description: translateAuthError(error) });
      return;
    }
    toast.success("E-mail reenviado", { description: "Confira também a caixa de spam." });
  };

  const avancar = async () => {
    const campos = ["nome", "email", "telefone", "password", "confirmPassword", "termsAccepted"] as const;
    const ok = await form.trigger(campos);
    if (!ok) {
      for (const campo of campos) if (form.getFieldState(campo).error) analytics.track("cadastro_erro", { campo });
      return;
    }
    analytics.track("cadastro_passo_concluido", { passo: 1 });
    setPasso(2);
  };

  const iniciou = useRef(false);
  const aoPreencher = () => {
    if (iniciou.current) return;
    iniciou.current = true;
    analytics.track("cadastro_iniciado");
  };

  const handleGoogle = async () => {
    setIsGoogleLoading(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      toast.error("Erro ao continuar com Google", { description: translateAuthError(error) });
      setIsGoogleLoading(false);
    }
    // Em sucesso o browser redireciona para o Google; não há o que fazer aqui.
  };

  const passoAtual = resultado ? 3 : passo;
  const painel = {
    1: { titulo: "Primeiro, você.", texto: "Cada passo levanta uma parte da estrutura." },
    2: { titulo: "Agora, o escritório.", texto: "É o nome que aparece nas propostas e no portal do cliente." },
    3: { titulo: "Falta só confirmar.", texto: "Com o e-mail confirmado, a estrutura fica de pé." },
  }[passoAtual];
  const nomesDosPassos = ["Você", "Seu escritório", "Confirmar e-mail"];

  return (
    <AuthShell {...painel} passo={passoAtual}>
      {resultado !== "ja_existe" && (
        <ol aria-label="Passos do cadastro" className="mb-5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {nomesDosPassos.map((nome, i) => (
            <li
              key={nome}
              aria-current={passoAtual === i + 1 ? "step" : undefined}
              className={passoAtual === i + 1 ? "font-semibold text-ink" : "text-muted-foreground"}
            >
              {i + 1}. {nome}
            </li>
          ))}
        </ol>
      )}

      {resultado === "ja_existe" ? (
        <div className="animate-in fade-in duration-500">
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-soft">
            <UserCheck className="h-6 w-6 text-ink" />
          </div>
          <TituloAuth titulo="Esse e-mail já tem conta">
            <strong className="font-semibold text-ink">{form.getValues("email")}</strong> já está cadastrado na Pilar.
            Entre com sua senha ou crie uma nova se não lembrar.
          </TituloAuth>
          <div className="space-y-3">
            <Button variant="brand" className={botaoAuth} asChild>
              <Link to="/login">Entrar</Link>
            </Button>
            <Button variant="outline" className={botaoAuth} asChild>
              <Link to="/forgot-password">Recuperar senha</Link>
            </Button>
          </div>
        </div>
      ) : resultado === "enviado" ? (
        <div className="animate-in fade-in duration-500">
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-soft">
            <Mail className="h-6 w-6 text-ink" />
          </div>
          <TituloAuth titulo="Confira seu e-mail">
            Enviamos um link de confirmação para{" "}
            <strong className="font-semibold text-ink">{form.getValues("email")}</strong>. Clique nele para ativar sua
            conta e continuar.
          </TituloAuth>
          <p className="mb-5 text-sm text-muted-foreground">
            Não chegou em alguns minutos? Confira o spam ou peça um novo link.
          </p>
          <Button variant="outline" className={botaoAuth} onClick={handleReenviar} disabled={reenviando}>
            {reenviando ? <BusyMark className="h-4 w-4" /> : "Reenviar e-mail"}
          </Button>
        </div>
      ) : (
        <>
          {passo === 1 ? (
            <>
              <TituloAuth titulo="Criar sua conta">3 dias grátis, sem cartão.</TituloAuth>
              <GoogleButton
                onClick={handleGoogle}
                loading={isGoogleLoading}
                disabled={isLoading || !termsAccepted}
                className={botaoAuth}
              />
              {!termsAccepted && (
                <p className="mt-2 text-center text-xs text-muted-foreground">
                  Aceite os Termos abaixo para usar o Google.
                </p>
              )}
              <Divisor>ou com e-mail</Divisor>
            </>
          ) : (
            <TituloAuth titulo="Seu escritório">Como a sua empresa se chama?</TituloAuth>
          )}

          <Form {...form}>
            <form
              onSubmit={(e) => {
                if (passo === 1) {
                  e.preventDefault();
                  avancar();
                  return;
                }
                form.handleSubmit(handleSignup)(e);
              }}
              onChange={aoPreencher}
              className="space-y-4"
            >
              {passo === 1 ? (
                <>
                  <FormField
                    control={form.control}
                    name="nome"
                    render={({ field }) => (
                      <FormItem className="space-y-2">
                        <FormLabel className="text-ink-soft">Seu nome</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            autoFocus
                            autoComplete="name"
                            placeholder="Seu nome"
                            className={campoAuth}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem className="space-y-2">
                        <FormLabel className="text-ink-soft">E-mail de trabalho</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            type="email"
                            autoComplete="email"
                            placeholder="seu@empresa.com"
                            className={campoAuth}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="telefone"
                    render={({ field }) => (
                      <FormItem className="space-y-2">
                        <FormLabel className="text-ink-soft">Celular</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel"
                            placeholder="(11) 90000-0000"
                            className={campoAuth}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem className="space-y-2">
                        <FormLabel className="text-ink-soft">Senha</FormLabel>
                        <FormControl>
                          <SenhaInput {...field} autoComplete="new-password" />
                        </FormControl>
                        {password && <PasswordStrengthIndicator password={password} />}
                        <PasswordRequirements password={password ?? ""} />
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
                          <SenhaInput {...field} autoComplete="new-password" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="termsAccepted"
                    render={({ field }) => (
                      <FormItem className="space-y-0">
                        <div className="flex items-start gap-2">
                          <FormControl>
                            <Checkbox
                              checked={field.value}
                              onCheckedChange={field.onChange}
                              className="mt-0.5 data-[state=checked]:bg-brand data-[state=checked]:border-brand data-[state=checked]:text-ink"
                            />
                          </FormControl>
                          <FormLabel className="text-sm font-normal text-ink-soft leading-snug cursor-pointer select-none">
                            Li e concordo com os{" "}
                            <Link
                              to="/termos"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-ink underline underline-offset-2"
                            >
                              Termos de Uso
                            </Link>{" "}
                            e a{" "}
                            <Link
                              to="/privacidade"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-ink underline underline-offset-2"
                            >
                              Política de Privacidade
                            </Link>
                          </FormLabel>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <AvisoMedicaoUso />

                  <Button variant="brand" className={botaoAuth} type="submit">
                    Continuar
                  </Button>
                </>
              ) : (
                <>
                  <FormField
                    control={form.control}
                    name="companyName"
                    render={({ field }) => (
                      <FormItem className="space-y-2">
                        <FormLabel className="text-ink-soft">Nome da empresa</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            autoFocus
                            autoComplete="organization"
                            placeholder="Sua empresa"
                            className={campoAuth}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {captchaRequerido && (
                    <TurnstileWidget onToken={setCaptchaToken} onError={() => setCaptchaToken(null)} />
                  )}

                  <div className="flex gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      className={`${botaoAuth} w-auto px-7`}
                      onClick={() => setPasso(1)}
                    >
                      Voltar
                    </Button>
                    <Button
                      variant="brand"
                      className={botaoAuth}
                      type="submit"
                      disabled={!form.formState.isValid || isLoading || (captchaRequerido && !captchaToken)}
                    >
                      {isLoading ? (
                        <>
                          <BusyMark className="mr-2 h-4 w-4" /> Criando conta...
                        </>
                      ) : (
                        "Criar conta"
                      )}
                    </Button>
                  </div>
                </>
              )}
            </form>
          </Form>

          <p className="mt-6 text-sm text-ink-soft">
            Já tem conta?{" "}
            <Link to="/login" className={linkAuth}>
              Entrar
            </Link>
            {/* R34: "esqueci a senha" no rodapé do cadastro. */}
            {" · "}
            <Link to="/forgot-password" className={linkAuth}>
              Esqueci a senha
            </Link>
          </p>
        </>
      )}
    </AuthShell>
  );
}
