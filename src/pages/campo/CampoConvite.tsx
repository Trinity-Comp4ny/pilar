import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { passwordSchema } from "@/lib/passwordPolicy";
import { PasswordRequirements } from "@/components/PasswordRequirements";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { AuthShell } from "@/components/auth/AuthShell";
import { SenhaInput, TituloAuth, VoltarAuth, botaoAuth } from "@/components/auth/campos";
import { usePageTitle } from "@/hooks/usePageTitle";
import { setCampoToken } from "./useCampoAuth";

import { BusyMark } from "@/components/motion/BusyMark";
import { AvisoPrivacidadeConvidado } from "@/components/legal/AvisoPrivacidadeConvidado";

type Resp = { ok: boolean; token?: string; nome?: string; erro?: string };

const PAINEL = {
  produto: "campo",
  titulo: "O dia da obra, direto do canteiro.",
  texto: "Registre fotos, equipe e andamento pelo celular. O escritório vê na hora.",
  avisos: ["Diário enviado", "Fotos anexadas", "Equipe registrada"],
} as const;

export default function CampoConvite() {
  usePageTitle("Pilar Campo | Definir senha");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const novaSenha = searchParams.get("motivo") === "senha";
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [loading, setLoading] = useState(false);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const policy = passwordSchema.safeParse(senha);
    if (!policy.success) {
      toast.error("Senha não atende aos requisitos", { description: policy.error.issues[0]?.message });
      return;
    }
    if (senha !== confirma) {
      toast.error("As senhas não conferem");
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc("campo_convite_definir_senha", { p_token: token, p_senha: senha });
      if (error) throw error;
      const res = data as unknown as Resp;
      if (!res?.ok || !res.token) {
        toast.error("Não foi possível definir a senha", {
          description: res?.erro ?? "O convite pode ter expirado. Peça um novo ao responsável pela obra.",
        });
        return;
      }
      setCampoToken(res.token);
      toast.success("Senha definida");
      navigate("/campo", { replace: true });
    } catch {
      toast.error("Falha na conexão", { description: "Verifique a internet e tente de novo." });
    } finally {
      setLoading(false);
    }
  };

  const painel = { ...PAINEL, avisos: [...PAINEL.avisos] };

  if (!token) {
    return (
      <AuthShell {...painel}>
        <TituloAuth titulo="Link inválido">
          Este link de convite está incompleto. Peça ao responsável pela obra para reenviar.
        </TituloAuth>
        <Button variant="outline" className={botaoAuth} onClick={() => navigate("/campo/login")}>
          Ir para o login
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell {...painel}>
      <TituloAuth titulo={novaSenha ? "Crie sua senha nova" : "Defina sua senha"}>
        Escolha a senha do seu acesso ao Pilar Campo.
      </TituloAuth>

      <form onSubmit={salvar} className="space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="nova" className="text-ink-soft">
            Nova senha
          </Label>
          <SenhaInput id="nova" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
          <PasswordRequirements password={senha} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirma" className="text-ink-soft">
            Repita a senha
          </Label>
          <SenhaInput
            id="confirma"
            nomeCampo="confirmação da senha"
            autoComplete="new-password"
            value={confirma}
            onChange={(e) => setConfirma(e.target.value)}
          />
        </div>

        <Button type="submit" variant="brand" className={botaoAuth} disabled={loading}>
          {loading && <BusyMark className="mr-2 h-5 w-5" />}
          {novaSenha ? "Salvar nova senha" : "Definir senha e entrar"}
        </Button>
      </form>
      <AvisoPrivacidadeConvidado className="mt-6 text-left" />
      {novaSenha && <VoltarAuth to="/campo/login">Voltar para o login</VoltarAuth>}
    </AuthShell>
  );
}
