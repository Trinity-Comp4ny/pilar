import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePageTitle } from "@/hooks/usePageTitle";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { captchaAcessoRequerido, loginAcesso } from "@/lib/acessoLogin";
import { getCampoToken, setCampoToken } from "./useCampoAuth";

import { BusyMark } from "@/components/motion/BusyMark";
import { AvisoPrivacidadeConvidado } from "@/components/legal/AvisoPrivacidadeConvidado";
import { AuthShell } from "@/components/auth/AuthShell";
import { SenhaInput, TituloAuth, botaoAuth, campoAuth, linkDiscreto } from "@/components/auth/campos";

type LoginResp = { ok: boolean; token?: string; nome?: string; must_change_senha?: boolean; erro?: string };

export default function CampoLogin() {
  usePageTitle("Pilar Campo | Entrar");
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [loading, setLoading] = useState(false);
  // Turnstile: token de uso único; depois de cada tentativa o widget é remontado.
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);

  // Já tem sessão? vai direto.
  useEffect(() => {
    if (getCampoToken()) navigate("/campo", { replace: true });
  }, [navigate]);

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !senha) {
      toast.error("Informe email e senha");
      return;
    }
    setLoading(true);
    try {
      const r = await loginAcesso("campo", email.trim(), senha, captchaToken);
      if (r.limite) {
        toast.error("Muitas tentativas", { description: "Aguarde alguns minutos e tente novamente." });
        return;
      }
      if (r.captcha) {
        toast.error("Verificação não concluída", { description: "Refaça a verificação e tente de novo." });
        return;
      }
      const res = r.data as LoginResp | null;
      if (!res?.ok || !res.token) {
        toast.error("Não foi possível entrar", { description: res?.erro ?? "Email ou senha inválidos" });
        return;
      }
      setCampoToken(res.token);
      navigate(res.must_change_senha ? "/campo/senha" : "/campo", { replace: true });
    } catch {
      toast.error("Falha na conexão", { description: "Verifique a internet e tente de novo." });
    } finally {
      setCaptchaToken(null);
      setCaptchaKey((k) => k + 1);
      setLoading(false);
    }
  };

  return (
    <AuthShell
      produto="campo"
      titulo="O dia da obra, direto do canteiro."
      texto="Registre fotos, equipe e andamento pelo celular. O escritório vê na hora."
      avisos={["Diário enviado", "Fotos anexadas", "Equipe registrada"]}
      pilarNoCelular
    >
      <TituloAuth titulo="Entrar no Pilar Campo">Registre o dia da obra pelo celular.</TituloAuth>

      <form onSubmit={entrar} className="space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="email" className="text-ink-soft">
            E-mail
          </Label>
          <Input
            id="email"
            type="email"
            inputMode="email"
            autoCapitalize="none"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="seu@email.com"
            className={campoAuth}
          />
        </div>
        <div className="relative space-y-1.5">
          <Label htmlFor="senha" className="text-ink-soft">
            Senha
          </Label>
          <SenhaInput
            id="senha"
            autoComplete="current-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
          {/* Depois do campo no documento: o Tab vai do e-mail para a senha. */}
          <Link to="/campo/esqueci-senha" className={`absolute right-0 top-0 !mt-0 text-[13px] ${linkDiscreto}`}>
            Esqueci a senha
          </Link>
        </div>

        {captchaAcessoRequerido && (
          <TurnstileWidget key={captchaKey} onToken={setCaptchaToken} onError={() => setCaptchaToken(null)} />
        )}

        <Button
          type="submit"
          variant="brand"
          className={botaoAuth}
          disabled={loading || (captchaAcessoRequerido && !captchaToken)}
        >
          {loading && <BusyMark className="mr-2 h-5 w-5" />}
          Entrar
        </Button>
      </form>

      <p className="mt-6 text-sm text-muted-foreground">O acesso é criado pelo escritório.</p>
      <AvisoPrivacidadeConvidado className="mt-3 text-left" />
    </AuthShell>
  );
}
