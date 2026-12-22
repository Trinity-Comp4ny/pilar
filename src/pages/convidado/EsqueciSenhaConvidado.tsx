import { useState } from "react";
import { Mail } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BusyMark } from "@/components/motion/BusyMark";
import { AuthShell } from "@/components/auth/AuthShell";
import { TituloAuth, VoltarAuth, botaoAuth, campoAuth } from "@/components/auth/campos";
import type { ProdutoConvidado } from "@/components/auth/produtos";
import { usePageTitle } from "@/hooks/usePageTitle";

const TELAS = {
  campo: {
    titulo: "Pilar Campo | Esqueci a senha",
    login: "/campo/login",
    semEmail: "Você entra com um login criado pelo escritório, sem e-mail? Peça a senha ao responsável pela obra.",
  },
  portal: {
    titulo: "Portal | Esqueci a senha",
    login: "/cliente/login",
    semEmail: "Use o e-mail em que você recebeu o convite do escritório.",
  },
} as const;

/** "Esqueci a senha" do Pilar Campo e do Portal do Cliente: pede o e-mail e envia o link. */
export default function EsqueciSenhaConvidado({ produto }: { produto: ProdutoConvidado }) {
  const tela = TELAS[produto];
  usePageTitle(tela.titulo);
  const [email, setEmail] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviadoPara, setEnviadoPara] = useState<string | null>(null);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    const limpo = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpo)) {
      toast.error("Informe um e-mail válido");
      return;
    }
    setEnviando(true);
    const { error } = await supabase.functions.invoke("convidado-esqueci-senha", {
      body: { produto, email: limpo },
    });
    setEnviando(false);
    if (error) {
      toast.error("Não foi possível enviar agora", { description: "Aguarde alguns minutos e tente de novo." });
      return;
    }
    setEnviadoPara(limpo);
  };

  return (
    <AuthShell
      produto={produto}
      titulo="Acontece com todo mundo."
      texto="O link chega no seu e-mail e leva direto para a senha nova."
    >
      {enviadoPara ? (
        <div className="animate-in fade-in duration-500">
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-soft">
            <Mail className="h-6 w-6 text-ink" />
          </div>
          {/* Mesmo texto exista a conta ou não: a tela não revela quem tem acesso. */}
          <TituloAuth titulo="Confira seu e-mail">
            Se houver um acesso para <strong className="font-semibold text-ink">{enviadoPara}</strong>, o link para
            criar a senha nova chega em instantes. Ele vale por 1 hora.
          </TituloAuth>
          <p className="text-sm text-muted-foreground">Não chegou? Confira o spam.</p>
        </div>
      ) : (
        <>
          <TituloAuth titulo="Recuperar a senha">
            Informe seu e-mail e mandamos um link para criar uma senha nova.
          </TituloAuth>
          <form onSubmit={enviar} noValidate className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-ink-soft">
                E-mail
              </Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
                className={campoAuth}
              />
            </div>
            <Button type="submit" variant="brand" className={botaoAuth} disabled={enviando}>
              {enviando && <BusyMark className="mr-2 h-4 w-4" />}
              Enviar link de recuperação
            </Button>
          </form>
          <p className="mt-5 text-sm text-muted-foreground">{tela.semEmail}</p>
        </>
      )}
      <VoltarAuth to={tela.login}>Voltar para o login</VoltarAuth>
    </AuthShell>
  );
}
