import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { toast } from "sonner";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { usePageTitle } from "@/hooks/usePageTitle";
import { PasswordStrengthIndicator } from "@/components/PasswordStrengthIndicator";
import { getSafeErrorMessage } from "@/lib/safeError";
import { TERMS_VERSION, PRIVACY_VERSION } from "@/lib/legalVersions";
import {
  profileSetupSchema,
  profileSetupOAuthSchema,
  profileSetupDonoSchema,
  profileSetupDonoOAuthSchema,
  profileSetupDefaultValues,
  type ProfileSetupFormData,
} from "@/schemas";

import { BusyMark } from "@/components/motion/BusyMark";
import { CampoImagem } from "@/components/onboarding/CampoImagem";
import { enviarFoto } from "@/lib/envioDeImagem";
import { EscolhaChips } from "@/components/forms/EscolhaChips";
import { FUNCOES } from "@/lib/perfilEscritorio";
import { EtapasProgress } from "@/components/onboarding/EtapasProgress";
import { ROTULOS_CADASTRO_CONVIDADO, ROTULOS_CADASTRO_DONO } from "@/lib/onboarding/etapasCadastro";
import { aplicarPainelDoConvidado } from "@/lib/onboarding/aplicar";
import { ROLE_LABEL } from "@/lib/permissions";
import { analytics } from "@/lib/analytics";
import { AvisoMedicaoUso } from "@/components/AvisoMedicaoUso";
import { AuthShell } from "@/components/auth/AuthShell";
import { SenhaInput, TituloAuth, botaoAuth, campoAuth } from "@/components/auth/campos";
import { Label } from "@/components/ui/label";

/**
 * Quem está entrando (SPEC 149). O dono configura o escritório depois desta
 * tela (3 etapas); o convidado entra num escritório que já existe, então é uma
 * tela só, com quem convidou e com qual papel no topo.
 */
type Entrada =
  | { tipo: "dono" }
  | { tipo: "convidado"; empresaNome: string | null; papel: string | null; convidadoPor: string | null };

/** Duas primeiras iniciais; undefined enquanto não há nome. */
function iniciaisDe(nome: string): string | undefined {
  const partes = nome.split(/\s+/).filter(Boolean).slice(0, 2);
  return partes.length > 0 ? partes.map((p) => p[0].toUpperCase()).join("") : undefined;
}

export default function ProfileSetup() {
  usePageTitle("Configuração do Perfil");
  const [isLoading, setIsLoading] = useState(false);
  const [passo, setPasso] = useState<1 | 2>(1);
  const [userId, setUserId] = useState<string | null>(null);
  const [fotoUrl, setFotoUrl] = useState<string | null>(null);
  const [emailDoConvite, setEmailDoConvite] = useState("");
  // Quem já tem senha (OAuth do Google, ou self-serve que definiu no /cadastro)
  // não redefine senha aqui: escondemos o campo e pulamos o updateUser({ password }).
  // Só o dono que chega por magic link do checkout (com invite_token) ainda define.
  // Ref para o resolver ler o valor atual sem recriar o form; state para re-render.
  const [pulaSenha, setPulaSenha] = useState(false);
  const pulaSenhaRef = useRef(false);
  // Só o convidado responde a função aqui; o dono responde nas perguntas do escritório (SPEC 194).
  const ehConvidadoRef = useRef(false);
  // null = ainda não sabemos (carregando); evita liberar o botão antes de checar.
  const [hasAcceptedTerms, setHasAcceptedTerms] = useState<boolean | null>(null);
  const [empresaId, setEmpresaId] = useState<string | null>(null);
  const [modulosDaEmpresa, setModulosDaEmpresa] = useState<unknown>(null);
  const [entrada, setEntrada] = useState<Entrada>({ tipo: "dono" });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { refreshProfile } = useAuth();

  const resolver = useMemo<Resolver<ProfileSetupFormData>>(() => {
    return (values, context, options) => {
      const [comSenha, semSenha] = ehConvidadoRef.current
        ? [profileSetupSchema, profileSetupOAuthSchema]
        : [profileSetupDonoSchema, profileSetupDonoOAuthSchema];
      const schema = pulaSenhaRef.current ? semSenha : comSenha;
      const resolverDoSchema = zodResolver(schema) as unknown as Resolver<ProfileSetupFormData>;
      return resolverDoSchema(values, context, options);
    };
  }, []);

  const form = useForm<ProfileSetupFormData>({
    resolver,
    mode: "onChange",
    defaultValues: profileSetupDefaultValues,
  });

  const password = form.watch("password");
  const termsAccepted = form.watch("termsAccepted");
  const ehConvidado = entrada.tipo === "convidado";

  // Dono: acesso, contato, escritório e plano. Convidado: só as duas primeiras.
  const rotulos = ehConvidado ? ROTULOS_CADASTRO_CONVIDADO : ROTULOS_CADASTRO_DONO;

  // Valida só os campos do passo 1 antes de avançar para o contato.
  const avancar = async () => {
    const campos: ("firstName" | "lastName" | "password" | "termsAccepted")[] = ["firstName", "lastName"];
    if (!pulaSenha) campos.push("password");
    const ok = await form.trigger(campos);
    if (!ok) return;
    setPasso(2);
  };

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;
        setUserId(user.id);

        // OAuth = provider google no app_metadata, ou identidade google sem
        // identidade 'email' (conta que nunca teve senha própria).
        const provider = user.app_metadata?.provider;
        const identities = user.identities ?? [];
        const temGoogle = identities.some((i) => i.provider === "google");
        const temEmail = identities.some((i) => i.provider === "email");
        const oauth = provider === "google" || (temGoogle && !temEmail);
        // Self-serve não carrega invite_token no metadata (só checkout/convite têm).
        // Esse cadastro já definiu a senha no /cadastro, então aqui não redefine.
        const temToken = Boolean(user.user_metadata?.invite_token);
        const semSenhaPendente = oauth || !temToken;
        pulaSenhaRef.current = semSenhaPendente;
        setPulaSenha(semSenhaPendente);
        form.clearErrors();

        const { data: profile } = await supabase
          .from("profiles")
          .select(
            "first_name, last_name, contato, email, avatar_url, empresa_id, funcao, role, empresas(nome, onboarding_completed, modulos_ocultos)"
          )
          .eq("id", user.id)
          .single();

        if (profile) {
          setFotoUrl(profile.avatar_url ?? null);
          setEmailDoConvite(profile.email ?? user.email ?? "");
          form.reset({
            firstName: profile.first_name ?? "",
            lastName: profile.last_name ?? "",
            phone: profile.contato ?? "",
            funcao: profile.funcao ?? "",
            password: "",
          });
          setEmpresaId(profile.empresa_id ?? null);
          setModulosDaEmpresa(profile.empresas?.modulos_ocultos ?? null);
          const ehAdmin = profile.role === "admin" || profile.role === "ultra_admin";
          const escritorioPronto = Boolean(profile.empresas?.onboarding_completed);
          if (!ehAdmin || escritorioPronto) {
            ehConvidadoRef.current = true;
            const convidadoPor = user.user_metadata?.convidado_por;
            setEntrada({
              tipo: "convidado",
              empresaNome: profile.empresas?.nome ?? null,
              papel: profile.role ? (ROLE_LABEL[profile.role] ?? null) : null,
              convidadoPor: typeof convidadoPor === "string" && convidadoPor.trim() ? convidadoPor.trim() : null,
            });
          }
        }

        // SPEC 049: quem já aceitou em /cadastro (self-serve com terms_accepted
        // no metadata) não vê o checkbox de novo aqui.
        const { data: acceptance } = await supabase
          .from("terms_acceptances")
          .select("id")
          .eq("user_id", user.id)
          .limit(1)
          .maybeSingle();
        setHasAcceptedTerms(Boolean(acceptance));
      } finally {
        // profile load complete
      }
    };
    loadProfile();
  }, [form]);

  const handleUpdate = async (values: ProfileSetupFormData) => {
    setIsLoading(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Usuário não logado");

      // 1. Definir a senha PRIMEIRO (fluxo email/senha). Marcar onboarding antes
      //    disso deixava o usuário "onboarded sem senha" se o updateUser falhasse.
      //    Conta OAuth (Google) já tem identidade verificada e não define senha aqui.
      if (!pulaSenha) {
        const { error: pwdError } = await supabase.auth.updateUser({
          password: values.password,
        });
        if (pwdError) throw pwdError;
      }

      // 2. Registrar o aceite dos Termos/Privacidade se ainda não existir (SPEC 049).
      //    Quem já aceitou em /cadastro (self-serve) chega aqui com hasAcceptedTerms
      //    true e pula isso; Google/convite/checkout gravam aqui pela primeira vez.
      if (!hasAcceptedTerms) {
        const { error: termsError } = await supabase.from("terms_acceptances").insert({
          user_id: user.id,
          empresa_id: empresaId,
          terms_version: TERMS_VERSION,
          privacy_version: PRIVACY_VERSION,
          source: "profile_setup",
        });
        if (termsError) throw termsError;
        // O banner de reaceite já consultou (e guardou "sem aceite") enquanto esta tela estava aberta;
        // sem isto, conta recém-criada via checkout via "Atualizamos os Termos" no primeiro acesso.
        await queryClient.invalidateQueries({ queryKey: ["aceite-termos", user.id] });
      }

      // 3. Só então gravar o perfil e concluir o onboarding.
      const { error } = await supabase
        .from("profiles")
        .update({
          first_name: values.firstName.trim(),
          last_name: values.lastName.trim(),
          contato: values.phone,
          ...(values.funcao ? { funcao: values.funcao } : {}),
          onboarding_completed: true,
        })
        .eq("id", user.id);

      if (error) throw error;

      // O Início do convidado já abre com o que a função dele usa.
      if (ehConvidado) await aplicarPainelDoConvidado(values.funcao, modulosDaEmpresa);

      // 4. Forçar refresh do contexto para garantir que PrivateRoute leia onboarding_completed: true
      await refreshProfile();

      analytics.track("onboarding_etapa_concluida", {
        etapa: "perfil",
        entrada: entrada.tipo,
        funcao: values.funcao || "sem_resposta",
        tem_foto: Boolean(fotoUrl),
      });

      const { data: updatedProfile } = await supabase
        .from("profiles")
        .select("role, empresas(onboarding_completed)")
        .eq("id", user.id)
        .single();

      const isAdmin = updatedProfile?.role === "admin" || updatedProfile?.role === "ultra_admin";
      const needsCompanySetup = isAdmin && !updatedProfile?.empresas?.onboarding_completed;

      if (!needsCompanySetup) {
        toast.success("Tudo pronto.", { description: "Boas-vindas à Pilar." });
      }
      navigate(needsCompanySetup ? "/company-setup" : "/inicio");
    } catch (err: unknown) {
      toast.error("Erro ao salvar", { description: getSafeErrorMessage(err) });
    } finally {
      setIsLoading(false);
    }
  };

  const empresaDoConvite = entrada.tipo === "convidado" ? entrada.empresaNome : null;
  const quemConvidou = entrada.tipo === "convidado" ? entrada.convidadoPor : null;
  const iniciais = quemConvidou && iniciaisDe(quemConvidou);

  return (
    <AuthShell
      titulo={empresaDoConvite ? `A equipe do ${empresaDoConvite} está aqui.` : "Quase pronto."}
      texto={
        empresaDoConvite
          ? "Projetos, obras e financeiro do escritório no mesmo lugar."
          : "Vamos deixar sua conta pronta com o essencial. Leva poucos minutos."
      }
    >
      <div className="animate-in fade-in duration-500">
        <div className="mb-8">
          <EtapasProgress etapa={passo} rotulos={rotulos} />
        </div>

        {entrada.tipo === "convidado" && (entrada.convidadoPor || entrada.papel) && (
          <div className="mb-5 flex items-center gap-3">
            {iniciais && (
              <span
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-ink"
              >
                {iniciais}
              </span>
            )}
            <p className="text-sm text-ink">
              {entrada.convidadoPor ? (
                <>
                  <span className="font-medium">{entrada.convidadoPor}</span> convidou você
                </>
              ) : (
                "Você foi convidado"
              )}
              {entrada.papel && (
                <>
                  {" "}
                  como <span className="font-medium">{entrada.papel}</span>
                </>
              )}
              .
            </p>
          </div>
        )}

        <TituloAuth
          titulo={
            empresaDoConvite
              ? `Boas-vindas ao ${empresaDoConvite}`
              : passo === 2
                ? "Como falamos com você"
                : "Seu acesso"
          }
        >
          {passo === 2
            ? "Usamos o celular só para avisos importantes da sua conta."
            : pulaSenha
              ? "Confirme seu nome para continuar."
              : "Seu nome e uma senha. Leva menos de um minuto."}
        </TituloAuth>

        <Form {...form}>
          <form
            onSubmit={(e) => {
              // Enter no passo 1 avança em vez de tentar salvar com o contato vazio.
              if (passo === 1) {
                e.preventDefault();
                void avancar();
                return;
              }
              void form.handleSubmit(handleUpdate)(e);
            }}
            className="space-y-5"
          >
            {passo === 1 ? (
              <>
                {userId && (
                  <CampoImagem
                    alvo="foto"
                    url={fotoUrl}
                    reserva={iniciaisDe(`${form.watch("firstName")} ${form.watch("lastName")}`)}
                    rotulo="Colocar sua foto"
                    ajuda="Opcional. A equipe reconhece você nas tarefas."
                    enviar={(arquivo) => enviarFoto(userId, arquivo)}
                    onEnviada={setFotoUrl}
                  />
                )}

                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="firstName"
                    render={({ field }) => (
                      <FormItem className="space-y-2">
                        <FormLabel className="text-ink-soft font-medium">
                          Nome <span className="text-danger-mid">*</span>
                        </FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="Ex: Maria" className={campoAuth} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="lastName"
                    render={({ field }) => (
                      <FormItem className="space-y-2">
                        <FormLabel className="text-ink-soft font-medium">
                          Sobrenome <span className="text-danger-mid">*</span>
                        </FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="Ex: Souza" className={campoAuth} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {ehConvidado && emailDoConvite && (
                  <div className="space-y-1.5">
                    <Label htmlFor="email-convite" className="text-ink-soft">
                      E-mail
                    </Label>
                    <Input id="email-convite" value={emailDoConvite} readOnly disabled className={campoAuth} />
                    <p className="text-xs text-muted-foreground">É o e-mail do convite. Não dá para trocar aqui.</p>
                  </div>
                )}

                {!pulaSenha && (
                  <>
                    <FormField
                      control={form.control}
                      name="password"
                      render={({ field }) => (
                        <FormItem className="space-y-2">
                          <FormLabel className="text-ink-soft font-medium">
                            Nova senha <span className="text-danger-mid">*</span>
                          </FormLabel>
                          <FormControl>
                            <SenhaInput {...field} autoComplete="new-password" />
                          </FormControl>
                          {password && <PasswordStrengthIndicator password={password} />}
                          <p className="text-xs text-ink-soft">
                            Mínimo 12 caracteres, com maiúscula, minúscula, número e símbolo.
                          </p>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </>
                )}

                {hasAcceptedTerms === false && (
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
                      </FormItem>
                    )}
                  />
                )}

                {hasAcceptedTerms === false && <AvisoMedicaoUso />}

                {hasAcceptedTerms === true && (
                  <p className="text-xs text-ink-soft">
                    Você já aceitou os{" "}
                    <Link to="/termos" target="_blank" rel="noopener noreferrer" className="text-ink underline">
                      Termos de Uso
                    </Link>{" "}
                    e a{" "}
                    <Link to="/privacidade" target="_blank" rel="noopener noreferrer" className="text-ink underline">
                      Política de Privacidade
                    </Link>
                    .
                  </p>
                )}

                <Button
                  variant="brand"
                  className={botaoAuth}
                  type="button"
                  onClick={avancar}
                  disabled={hasAcceptedTerms === null || (hasAcceptedTerms === false && !termsAccepted)}
                >
                  Continuar
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </>
            ) : (
              <>
                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem className="space-y-2">
                      <FormLabel className="text-ink-soft font-medium">
                        Celular (WhatsApp) <span className="text-danger-mid">*</span>
                      </FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="tel"
                          placeholder="(00) 00000-0000"
                          className={campoAuth}
                          onChange={(e) => {
                            const value = e.target.value.replace(/\D/g, "");
                            const formatted = value
                              .replace(/^(\d{2})/, "($1) ")
                              .replace(/(\d{5})(\d)/, "$1-$2")
                              .slice(0, 15);
                            field.onChange(formatted);
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {ehConvidado && (
                  <FormField
                    control={form.control}
                    name="funcao"
                    render={({ field }) => (
                      <FormItem className="space-y-2">
                        <FormLabel className="text-ink-soft font-medium">
                          Sua função no escritório <span className="text-danger-mid">*</span>
                        </FormLabel>
                        <FormControl>
                          <EscolhaChips
                            ariaLabel="Sua função no escritório"
                            opcoes={FUNCOES}
                            value={field.value || null}
                            onChange={field.onChange}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}

                <Button variant="brand" className={botaoAuth} type="submit" disabled={isLoading}>
                  {isLoading ? (
                    <>
                      <BusyMark className="mr-2 h-4 w-4" /> Salvando...
                    </>
                  ) : (
                    <>
                      Continuar
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
                <button
                  type="button"
                  onClick={() => setPasso(1)}
                  className="flex items-center gap-2 text-sm font-medium text-ink-soft hover:text-ink transition-colors"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Voltar
                </button>
              </>
            )}
          </form>
        </Form>

        <p className="mt-5 text-xs text-muted-foreground">
          Ao continuar, você confirma que as informações acima estão corretas.
        </p>
      </div>
    </AuthShell>
  );
}
