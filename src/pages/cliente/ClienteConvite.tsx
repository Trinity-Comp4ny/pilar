import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { setPortalToken } from "@/hooks/useClienteAuth";
import { usePageTitle } from "@/hooks/usePageTitle";
import { passwordResetSchema, passwordResetDefaultValues, type PasswordResetFormData } from "@/schemas";
import { Label } from "@/components/ui/label";
import { AuthShell } from "@/components/auth/AuthShell";
import { SenhaInput, TituloAuth, VoltarAuth, botaoAuth, campoAuth } from "@/components/auth/campos";
import { PasswordRequirements } from "@/components/PasswordRequirements";
import { PageLoader } from "@/components/motion/PageLoader";

import { BusyMark } from "@/components/motion/BusyMark";
import { AvisoPrivacidadeConvidado } from "@/components/legal/AvisoPrivacidadeConvidado";

type ConviteResp = { ok: boolean; token?: string; nome?: string; erro?: string };
type ConviteInfo = { ok: boolean; nome?: string; email?: string; empresa?: string; erro?: string };
type Estado =
  | { fase: "carregando" }
  | { fase: "invalido" }
  | { fase: "boas-vindas"; info: ConviteInfo }
  | { fase: "senha"; info: ConviteInfo };

const PAINEL = {
  produto: "portal",
  titulo: "Sua obra, às claras.",
  texto: "Acompanhe o progresso, veja as etapas e confira as entregas em um só lugar.",
  avisos: ["Etapa concluída", "Fotos novas da obra", "Documento disponível"],
} as const;

export default function ClienteConvite() {
  usePageTitle("Portal | Definir senha");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const novaSenha = searchParams.get("motivo") === "senha";
  const [isLoading, setIsLoading] = useState(false);
  const [estado, setEstado] = useState<Estado>(token ? { fase: "carregando" } : { fase: "invalido" });

  useEffect(() => {
    if (!token) return;
    let ativo = true;
    const carregar = async () => {
      try {
        const { data, error } = await supabase.rpc("portal_convite_consultar", { p_token: token });
        if (!ativo) return;
        const info = data as unknown as ConviteInfo | null;
        if (error || !info?.ok || !info.email) {
          setEstado({ fase: "invalido" });
          return;
        }
        setEstado({ fase: novaSenha ? "senha" : "boas-vindas", info });
      } catch {
        if (ativo) setEstado({ fase: "invalido" });
      }
    };
    void carregar();
    return () => {
      ativo = false;
    };
  }, [token, novaSenha]);

  const form = useForm<PasswordResetFormData>({
    resolver: zodResolver(passwordResetSchema),
    mode: "onChange",
    defaultValues: passwordResetDefaultValues,
  });

  const handleSubmit = async (values: PasswordResetFormData) => {
    if (!token) return;
    setIsLoading(true);
    try {
      const { data, error } = await supabase.rpc("portal_convite_definir_senha", {
        p_token: token,
        p_senha: values.password,
      });

      if (error) throw error;
      const res = data as unknown as ConviteResp;

      if (!res?.ok || !res.token) {
        toast.error("Não foi possível definir a senha", {
          description: res?.erro ?? "O convite pode ter expirado. Peça um novo ao escritório.",
        });
        return;
      }

      setPortalToken(res.token);
      toast.success("Senha definida", { description: `Bem-vindo, ${res.nome ?? "cliente"}.` });
      navigate("/cliente/dashboard");
    } catch {
      toast.error("Falha na conexão", { description: "Verifique sua internet e tente novamente." });
    } finally {
      setIsLoading(false);
    }
  };

  const senha = useWatch({ control: form.control, name: "password" });
  const { isValid } = form.formState;

  const painel = { ...PAINEL, avisos: [...PAINEL.avisos] };

  if (estado.fase === "carregando") {
    return (
      <AuthShell {...painel}>
        <PageLoader label={novaSenha ? "Abrindo seu link" : "Abrindo seu convite"} />
      </AuthShell>
    );
  }

  if (estado.fase === "invalido") {
    return (
      <AuthShell {...painel}>
        <TituloAuth titulo="Link inválido">
          {novaSenha
            ? "Este link já foi usado ou passou de 1 hora. Peça um novo."
            : token
              ? "Este convite não é mais válido. Peça ao escritório para reenviar o convite."
              : "Este link de convite está incompleto. Peça ao escritório para reenviar o convite."}
        </TituloAuth>
        {novaSenha ? (
          <>
            <Button variant="brand" className={botaoAuth} onClick={() => navigate("/cliente/esqueci-senha")}>
              Pedir um link novo
            </Button>
            <VoltarAuth to="/cliente/login">Voltar para o login</VoltarAuth>
          </>
        ) : (
          <Button variant="outline" className={botaoAuth} onClick={() => navigate("/cliente/login")}>
            Ir para o login
          </Button>
        )}
      </AuthShell>
    );
  }

  const { info } = estado;
  const empresa = info.empresa?.trim() || "Um escritório";

  if (estado.fase === "boas-vindas") {
    return (
      <AuthShell {...painel}>
        <div className="animate-in fade-in duration-500">
          <TituloAuth titulo="Você foi convidado">
            <strong className="font-semibold text-ink">{empresa}</strong> deu acesso a você ao portal do cliente na
            Pilar. Acompanhe seus projetos, entregas e documentos em um só lugar.
          </TituloAuth>
          <Button variant="brand" className={botaoAuth} onClick={() => setEstado({ fase: "senha", info })}>
            Criar conta
          </Button>
          <AvisoPrivacidadeConvidado className="mt-6 text-left" />
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell {...painel}>
      <TituloAuth titulo={novaSenha ? "Crie sua senha nova" : "Crie sua conta"}>
        Defina a senha do seu acesso ao portal do cliente.
      </TituloAuth>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="convite-email" className="text-ink-soft">
              E-mail
            </Label>
            <Input id="convite-email" type="email" value={info.email} readOnly disabled className={campoAuth} />
          </div>

          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem className="space-y-2">
                <FormLabel className="text-ink-soft">Nova senha</FormLabel>
                <FormControl>
                  <SenhaInput {...field} autoComplete="new-password" />
                </FormControl>
                <PasswordRequirements password={senha ?? ""} />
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
                  <SenhaInput {...field} nomeCampo="confirmação da senha" autoComplete="new-password" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <Button variant="brand" className={botaoAuth} type="submit" disabled={isLoading || !isValid}>
            {isLoading ? (
              <>
                <BusyMark className="mr-2 h-4 w-4" /> {novaSenha ? "Salvando..." : "Criando conta..."}
              </>
            ) : novaSenha ? (
              "Salvar nova senha"
            ) : (
              "Criar conta"
            )}
          </Button>
        </form>
      </Form>
      <AvisoPrivacidadeConvidado className="mt-6 text-left" />
      {novaSenha && <VoltarAuth to="/cliente/login">Voltar para o login</VoltarAuth>}
    </AuthShell>
  );
}
