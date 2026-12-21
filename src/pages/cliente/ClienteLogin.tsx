import { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getPortalToken, setPortalToken } from "@/hooks/useClienteAuth";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { captchaAcessoRequerido, loginAcesso } from "@/lib/acessoLogin";
import { usePageTitle } from "@/hooks/usePageTitle";
import { clienteLoginSchema, clienteLoginDefaultValues, type ClienteLoginFormData } from "@/schemas";

import { BusyMark } from "@/components/motion/BusyMark";
import { AvisoPrivacidadeConvidado } from "@/components/legal/AvisoPrivacidadeConvidado";
import { AuthShell } from "@/components/auth/AuthShell";
import { SenhaInput, TituloAuth, botaoAuth, campoAuth, linkDiscreto } from "@/components/auth/campos";

export default function ClienteLogin() {
  usePageTitle("Portal | Login");
  const navigate = useNavigate();
  const location = useLocation();
  const [isLoading, setIsLoading] = useState(false);
  // Turnstile: token de uso único; depois de cada tentativa o widget é remontado.
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);

  useEffect(() => {
    // Sessão expirou e o ClientePrivateRoute redirecionou pra cá: explica o motivo
    // em vez de deixar o cliente sem saber por que caiu no login.
    const reason = (location.state as { reason?: string } | null)?.reason;
    if (reason === "expired") {
      toast.info("Sua sessão expirou", { description: "Entre novamente para continuar." });
      // Limpa o state pra não repetir a mensagem ao recarregar ou voltar.
      window.history.replaceState({}, "");
    }
  }, [location.state]);

  const form = useForm<ClienteLoginFormData>({
    resolver: zodResolver(clienteLoginSchema),
    mode: "onChange",
    defaultValues: clienteLoginDefaultValues,
  });

  useEffect(() => {
    // Se já tem token válido, redireciona. Usa o verificador read-only: o
    // portal_verify_session rotaciona o token e devolve new_token; como esta
    // checagem descartava o new_token, o token guardado ficava obsoleto e o
    // dashboard revalidava com token velho, deslogando o cliente.
    const token = getPortalToken();
    if (token) {
      // (supabase as any): RPC nova ainda não está no types.ts gerado (rodar
      // gen:types pós-merge). Mesmo padrão de useFinanceChartData.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (supabase as any)
        .rpc("portal_verify_session_readonly", { p_token: token })
        .then(({ data }: { data: unknown }) => {
          if (data) navigate("/cliente/dashboard");
        });
    }
  }, [navigate]);

  const handleLogin = async (values: ClienteLoginFormData) => {
    setIsLoading(true);

    try {
      const r = await loginAcesso("portal", values.email, values.password, captchaToken);
      if (r.limite) {
        toast.error("Muitas tentativas", { description: "Aguarde alguns minutos e tente novamente." });
        return;
      }
      if (r.captcha) {
        toast.error("Verificação não concluída", { description: "Refaça a verificação e tente de novo." });
        return;
      }
      const data = r.data;
      if (!data) throw new Error("credencial");

      // RPC portal_login retorna Json no schema; estrutura { token, nome } é contrato do backend.
      const result = data as { token: string; nome: string };
      setPortalToken(result.token);

      toast.success("Login realizado!", { description: `Bem-vindo, ${result.nome}.` });

      navigate("/cliente/dashboard");
    } catch (err) {
      const isNetwork =
        err instanceof TypeError ||
        (err instanceof Error && /fetch|network|failed to fetch|timeout/i.test(err.message));
      if (isNetwork) {
        toast.error("Falha na conexão", {
          description: "Verifique sua internet e tente novamente.",
        });
      } else {
        toast.error("Erro ao fazer login", { description: "Email ou senha inválidos." });
      }
    } finally {
      setCaptchaToken(null);
      setCaptchaKey((k) => k + 1);
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      produto="portal"
      titulo="Sua obra, às claras."
      texto="Acompanhe o progresso, veja as etapas e confira as entregas em um só lugar."
      avisos={["Etapa concluída", "Fotos novas da obra", "Documento disponível"]}
      pilarNoCelular
    >
      <TituloAuth titulo="Entrar no portal">Acompanhe seus projetos em tempo real.</TituloAuth>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleLogin)} className="space-y-5">
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem className="space-y-2">
                <FormLabel className="text-ink-soft">E-mail</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    autoComplete="username"
                    type="email"
                    placeholder="seu@email.com"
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
                <Link
                  to="/cliente/esqueci-senha"
                  className={`absolute right-0 top-0 !mt-0 text-[13px] ${linkDiscreto}`}
                >
                  Esqueci a senha
                </Link>
              </FormItem>
            )}
          />

          {captchaAcessoRequerido && (
            <TurnstileWidget key={captchaKey} onToken={setCaptchaToken} onError={() => setCaptchaToken(null)} />
          )}

          <Button
            variant="brand"
            className={botaoAuth}
            type="submit"
            disabled={isLoading || (captchaAcessoRequerido && !captchaToken)}
          >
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

      <p className="mt-6 text-sm text-muted-foreground">Acesso exclusivo para clientes convidados pelo escritório.</p>
      <AvisoPrivacidadeConvidado className="mt-3 text-left" />
    </AuthShell>
  );
}
