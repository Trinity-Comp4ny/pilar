import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Fingerprint } from "lucide-react";
import { entrarComPasskey, passkeyDisponivel } from "@/lib/passkey";
import { usePageTitle } from "@/hooks/usePageTitle";
import { GoogleButton } from "@/components/GoogleButton";
import { loginSchema, loginDefaultValues, type LoginFormData } from "@/schemas";
import { STORAGE_KEYS } from "@/constants";
import { translateAuthError } from "@/lib/authErrors";
import { marcarLogin, ultimoMetodo } from "@/lib/ultimoLogin";
import { AuthShell } from "@/components/auth/AuthShell";
import { AtalhoProduto } from "@/components/auth/AtalhoProduto";
import {
  Divisor,
  SenhaInput,
  TituloAuth,
  botaoAuth,
  campoAuth,
  linkAuth,
  linkDiscreto,
} from "@/components/auth/campos";
import { analytics } from "@/lib/analytics";
import { CADASTRO_ABERTO, DEMO_URL } from "@/lib/contato";

import { BusyMark } from "@/components/motion/BusyMark";

export default function Login() {
  usePageTitle("Login");
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isPasskeyLoading, setIsPasskeyLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const ultimo = ultimoMetodo();

  const form = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    mode: "onChange",
    defaultValues: loginDefaultValues,
  });

  useEffect(() => {
    const checkUser = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session) {
        navigate("/inicio");
      }
    };
    checkUser();
  }, [navigate]);

  const handleLogin = async (values: LoginFormData) => {
    setIsLoading(true);

    const { data: loginAllowed, error: guardError } = await supabase.rpc("guard_login_attempt", {
      p_email: values.email,
    });
    // Fail-open: só bloqueia quando o guard NEGA explicitamente. Se a RPC de
    // rate-limit falha (erro de infra), não travar o login legítimo de todos.
    if (!guardError && loginAllowed === false) {
      toast.error("Muitas tentativas", {
        description: "Aguarde 15 minutos antes de tentar novamente.",
      });
      setIsLoading(false);
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    });

    if (error) {
      toast.error("Erro ao fazer login", {
        description: translateAuthError(error),
      });
      setIsLoading(false);
      return;
    }

    // Se MFA (aal2) é requerido, vai pro challenge sem toast de sucesso.
    // Toast só aparece quando login está de fato concluído (MfaChallenge dispara
    // "MFA verificado" após passar). PrivateRoute cuida dos redirects de onboarding.
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const mfaRequired = aal?.nextLevel === "aal2" && aal?.currentLevel === "aal1";

    if (rememberMe) {
      localStorage.setItem(STORAGE_KEYS.REMEMBER_ME, "1");
    } else {
      localStorage.removeItem(STORAGE_KEYS.REMEMBER_ME);
    }

    if (mfaRequired) {
      navigate("/mfa");
      setIsLoading(false);
      return;
    }

    marcarLogin("senha");
    toast.success("Login realizado com sucesso!", {
      description: "Bem-vindo de volta.",
    });
    sessionStorage.setItem("pilar_post_login", "1");
    navigate("/inicio");
    setIsLoading(false);
  };

  const handlePasskey = async () => {
    setIsPasskeyLoading(true);
    const r = await entrarComPasskey();
    if (!r.ok) {
      setIsPasskeyLoading(false);
      if (!r.cancelado) toast.error("Não foi possível entrar com biometria", { description: r.mensagem });
      return;
    }
    // Mesmo desfecho do login por senha: MFA (aal2) ainda é exigido quando ativo.
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.nextLevel === "aal2" && aal?.currentLevel === "aal1") {
      navigate("/mfa");
      setIsPasskeyLoading(false);
      return;
    }
    marcarLogin("passkey");
    sessionStorage.setItem("pilar_post_login", "1");
    navigate("/inicio");
    setIsPasskeyLoading(false);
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
    // Em sucesso o browser redireciona para o Google; marcarLogin roda no callback.
  };

  return (
    <AuthShell
      titulo="A estrutura que sustenta o escritório."
      texto="Proposta, projeto, obra e financeiro sobre a mesma base."
      avisos={["Proposta aprovada", "Diário de obra recebido", "Parcela recebida"]}
      pilarNoCelular
    >
      <TituloAuth titulo="Entrar na Pilar">Gestão para quem entrega projetos e obras.</TituloAuth>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleLogin)} className="space-y-5">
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
                    autoFocus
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
            name="password"
            render={({ field }) => (
              <FormItem className="relative space-y-2">
                <FormLabel className="block text-ink-soft">Senha</FormLabel>
                <FormControl>
                  <SenhaInput {...field} autoComplete="current-password" />
                </FormControl>
                <FormMessage />
                {/* Depois do campo no documento: o Tab vai do e-mail para a senha. */}
                <Link to="/forgot-password" className={`absolute right-0 top-0 !mt-0 text-[13px] ${linkDiscreto}`}>
                  Esqueci a senha
                </Link>
              </FormItem>
            )}
          />

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Checkbox
                id="remember-me"
                checked={rememberMe}
                onCheckedChange={(v) => setRememberMe(!!v)}
                className="h-[18px] w-[18px]"
              />
              <label htmlFor="remember-me" className="cursor-pointer select-none text-sm text-ink-soft">
                Manter conectado neste computador
              </label>
            </div>
            {ultimo === "senha" && (
              <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-medium text-ink">usado por último</span>
            )}
          </div>

          <Button variant="brand" className={botaoAuth} type="submit" disabled={isLoading}>
            {isLoading ? (
              <>
                <BusyMark className="mr-2 h-4 w-4" /> Entrando...
              </>
            ) : (
              "Entrar"
            )}
          </Button>
        </form>
      </Form>

      <Divisor>ou</Divisor>

      <div className="space-y-3">
        {passkeyDisponivel() && (
          <Button
            type="button"
            variant="outline"
            className={botaoAuth}
            loading={isPasskeyLoading}
            disabled={isLoading || isGoogleLoading}
            onClick={handlePasskey}
          >
            <Fingerprint className="mr-2 h-4 w-4" />
            Entrar com biometria
          </Button>
        )}

        <GoogleButton
          onClick={handleGoogle}
          loading={isGoogleLoading}
          disabled={isLoading}
          destaque={ultimo === "google"}
          className={botaoAuth}
        />
      </div>

      <p className="mt-6 text-sm text-ink-soft">
        Ainda não usa a Pilar?{" "}
        {CADASTRO_ABERTO ? (
          <>
            <Link to="/cadastro" className={linkAuth}>
              Criar conta
            </Link>{" "}
            · 3 dias grátis, sem cartão
          </>
        ) : (
          <a
            href={DEMO_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => analytics.track("demo_agendar_clicado", { origem: "login" })}
            className={linkAuth}
          >
            Agendar demonstração
          </a>
        )}
      </p>
      <nav aria-label="Outros acessos" className="mt-4 space-y-1.5 text-[13px] text-muted-foreground">
        <AtalhoProduto produto="portal" pergunta="É cliente?" acao="Acessar o portal" />
        <AtalhoProduto produto="campo" pergunta="Está na obra?" acao="Acessar o Pilar Campo" />
      </nav>
    </AuthShell>
  );
}
