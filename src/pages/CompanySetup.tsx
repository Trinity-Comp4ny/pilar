import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CampoImagem } from "@/components/onboarding/CampoImagem";
import { enviarLogo } from "@/lib/envioDeImagem";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { toast } from "sonner";
import { getSafeErrorMessage } from "@/lib/safeError";
import { analytics } from "@/lib/analytics";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Building2, Globe, Hash, Mail } from "lucide-react";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useAuth } from "@/contexts/AuthContext";
import {
  companySetupSchema,
  companySetupDefaultValues,
  type CompanySetupFormData,
  type CompanySetupFormInput,
} from "@/schemas";
import { Logo } from "@/components/Logo";
import { BusyMark } from "@/components/motion/BusyMark";
import { EtapasProgress } from "@/components/onboarding/EtapasProgress";
import { cn } from "@/lib/utils";
import { useConsultaCnpj, type ConsultaCnpj } from "@/hooks/useConsultaCnpj";
import { DISCIPLINAS, normalizarSite } from "@/lib/perfilEscritorio";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";
import { Esqueleto } from "@/components/motion/Esqueleto";
import { useOnboardingRespostas } from "@/hooks/useOnboardingRespostas";
import { ROTULOS_CADASTRO_DONO } from "@/lib/onboarding/etapasCadastro";
import { dorPrincipalDe, type RespostasOnboarding } from "@/lib/onboarding/dores";
import type { PlanoOnboarding } from "@/lib/onboarding/plano";
import { ROTA_TRAZER, primeiroPasso } from "@/lib/onboarding/personalizacao";
import { aplicarPersonalizacao } from "@/lib/onboarding/aplicar";
import { PainelPilar } from "@/components/auth/PainelPilar";

type Etapa = "escritorio" | "wizard";

function formatarCnpj(v: string): string {
  return v
    .replace(/\D/g, "")
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2")
    .slice(0, 18);
}

/**
 * Configuração do escritório pelo dono (SPEC 149), etapas 3 e 4 de 4:
 * "Seu escritório" (logo, nome, CNPJ, site, e-mail) e as perguntas que montam o app (SPEC 194).
 * Tudo que o ultra-admin anotou na criação já vem preenchido.
 */
export default function CompanySetup() {
  usePageTitle("Configuração da Empresa");
  const [etapa, setEtapa] = useState<Etapa>("escritorio");
  const [isLoading, setIsLoading] = useState(false);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [concluindo, setConcluindo] = useState(false);
  const navigate = useNavigate();
  const { user, profile, refreshProfile } = useAuth();

  const form = useForm<CompanySetupFormInput, unknown, CompanySetupFormData>({
    resolver: zodResolver(companySetupSchema),
    mode: "onChange",
    defaultValues: companySetupDefaultValues,
  });

  // Prefill com o que a empresa já tem (nome sempre; perfil quando o
  // ultra-admin anotou na criação).
  const { reset } = form;
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const empresa = profile?.empresas;
    if (!empresa || hydrated) return;
    reset({
      name: empresa.nome ?? "",
      cnpj: empresa.cnpj ? formatarCnpj(empresa.cnpj) : "",
      site: empresa.site ?? "",
      email: empresa.email ?? "",
    });
    setLogoUrl(empresa.logo_url ?? null);
    setHydrated(true);
  }, [profile?.empresas, hydrated, reset]);

  const empresaId = profile?.empresa_id ?? null;
  const receita = useConsultaCnpj(form.watch("cnpj") ?? "");

  // Grava o perfil do escritório já (sem concluir o onboarding), para
  // não perder o que foi digitado se a pessoa fechar a aba nas perguntas.
  const salvarEscritorio = async (values: CompanySetupFormData) => {
    if (!empresaId) {
      toast.error("Empresa não encontrada");
      return;
    }
    setIsLoading(true);
    try {
      // Endereço da Receita só preenche o que o escritório ainda não tem.
      const empresa = profile?.empresas;
      const enderecoReceita = receita.estado === "ok" ? receita.dados.endereco : null;
      const doEndereco = enderecoReceita
        ? {
            ...(!empresa?.endereco && enderecoReceita.logradouro ? { endereco: enderecoReceita.logradouro } : {}),
            ...(!empresa?.cidade && enderecoReceita.cidade ? { cidade: enderecoReceita.cidade } : {}),
            ...(!empresa?.estado && enderecoReceita.uf ? { estado: enderecoReceita.uf } : {}),
            ...(!empresa?.cep && enderecoReceita.cep ? { cep: enderecoReceita.cep } : {}),
          }
        : {};
      const { error } = await supabase
        .from("empresas")
        .update({
          nome: values.name,
          cnpj: values.cnpj || null,
          site: normalizarSite(values.site ?? ""),
          email: values.email || null,
          ...doEndereco,
        })
        .eq("id", empresaId);
      if (error) throw error;

      // CNPJ confirmado na Receita fica registrado como verificado (razão social,
      // situação, CNAE), pela mesma edge do nível Prata (SPEC 098). Não bloqueia:
      // se falhar, o CNPJ já está salvo e o cron de reverificação cobre.
      if (receita.estado === "ok" && values.cnpj) {
        await supabase.functions
          .invoke("verificar-documento", { body: { documento: values.cnpj.replace(/\D/g, "") } })
          .catch(() => undefined);
      }

      analytics.track("onboarding_etapa_concluida", {
        etapa: "escritorio",
        tem_site: Boolean(values.site),
        tem_cnpj: Boolean(values.cnpj),
        tem_email: Boolean(values.email),
        tem_logo: Boolean(logoUrl),
      });
      setEtapa("wizard");
    } catch (err: unknown) {
      toast.error("Erro ao salvar", { description: getSafeErrorMessage(err) });
    } finally {
      setIsLoading(false);
    }
  };

  const { respostas, carregando, salvar } = useOnboardingRespostas();

  // Quem fechou a aba no meio do onboarding volta direto de onde parou: o escritório já foi gravado.
  const retomou = !carregando && respostas.etapaAtual > 1 && !respostas.concluidoEm;
  useEffect(() => {
    if (retomou) setEtapa("wizard");
  }, [retomou]);

  const salvarRascunho = async (proximas: RespostasOnboarding) => {
    const ok = await salvar(proximas);
    if (!ok) toast.error("Não foi possível guardar suas respostas agora", { description: "Você pode continuar." });
  };

  const concluir = async (finais: RespostasOnboarding, plano: PlanoOnboarding) => {
    if (!empresaId || !user) return;
    setConcluindo(true);
    try {
      const { funcao, porte, tipoNegocio, inicio, entregas = [] } = finais.contexto;
      const { falhas, ocultos, exemploId } = await aplicarPersonalizacao(finais, empresaId, user.id);

      const disciplinas = entregas.filter((e) => DISCIPLINAS.some((d) => d.value === e));
      const { error } = await supabase
        .from("empresas")
        .update({
          objetivo_inicial: plano.objetivo,
          onboarding_completed: true,
          ...(porte ? { porte } : {}),
          ...(disciplinas.length > 0 ? { disciplinas } : {}),
        })
        .eq("id", empresaId);
      if (error) throw error;

      await salvar({ ...finais, concluidoEm: new Date().toISOString() });
      // Atualizar o perfil faz o guarda de rota tirar a pessoa daqui: o destino vai junto para ele respeitar.
      const destino =
        inicio === "trazer"
          ? ROTA_TRAZER
          : inicio === "explorar" && exemploId
            ? `/projetos/${exemploId}`
            : (primeiroPasso(inicio)?.rota ?? "/inicio");
      navigate("/company-setup", { replace: true, state: { destino } });
      await refreshProfile();

      analytics.track("onboarding_dor_escolhida", {
        dores: finais.dores,
        principal: dorPrincipalDe(finais.dores, finais.dorPrincipal) ?? "sem_resposta",
      });
      analytics.track("onboarding_plano_gerado", {
        passos: plano.passos.map((p) => p.key),
        minutos: plano.minutosTotal,
      });
      analytics.track("onboarding_personalizado", {
        tipo_negocio: tipoNegocio ?? "sem_resposta",
        funcao: funcao ?? "sem_resposta",
        porte: porte ?? "sem_resposta",
        inicio: inicio ?? "sem_resposta",
        modulos_ocultos: ocultos,
        falhas,
        tem_exemplo: Boolean(exemploId),
      });
      analytics.track("onboarding_objetivo_escolhido", { objetivo: plano.objetivo });
      analytics.track("empresa_onboarding_concluido", { empresa_id: empresaId });

      // Sem o exemplo a pessoa não perde nada que escolheu: fica só no monitoramento.
      if (falhas.some((f) => f !== "exemplo")) {
        toast.warning("Parte da personalização não foi salva", {
          description: "Você ajusta o menu em Configurações e os blocos no próprio Início.",
        });
      } else if (inicio !== "trazer") {
        // Em "trazer", a janela de importação abre em seguida e o aviso cobriria o botão dela no celular.
        toast.success("Escritório configurado.", { description: "Boas-vindas à Pilar." });
      }
      navigate(destino, { replace: true });
    } catch (err: unknown) {
      toast.error("Erro ao salvar", { description: getSafeErrorMessage(err) });
    } finally {
      setConcluindo(false);
    }
  };

  if (etapa === "wizard") {
    if (carregando) return <Esqueleto forma="formulario" label="Preparando seu onboarding" />;
    const nome = profile?.first_name?.trim() || "bem-vindo";
    return (
      <OnboardingWizard
        nome={nome}
        empresaNome={form.getValues("name") || profile?.empresas?.nome || "seu escritório"}
        respostasIniciais={{
          ...respostas,
          // O que já se sabe entra marcado: a pessoa confirma em vez de responder de novo.
          contexto: {
            entregas: (profile?.empresas?.disciplinas ?? []).filter((d) => d !== "outra"),
            funcao: profile?.funcao ?? undefined,
            porte: profile?.empresas?.porte ?? undefined,
            ...respostas.contexto,
          },
        }}
        onSalvar={salvarRascunho}
        onConcluir={concluir}
        onResponder={(pergunta, respondeu) =>
          analytics.track("onboarding_pergunta_respondida", { pergunta, respondeu })
        }
        concluindo={concluindo}
        onVoltarAoCadastro={() => setEtapa("escritorio")}
      />
    );
  }

  return (
    <div className="landing-grain min-h-dvh w-full flex overflow-hidden bg-paper">
      <div className="w-full lg:w-1/2 flex items-start lg:items-center justify-center p-8 lg:p-16 bg-paper relative overflow-y-auto">
        <Link
          to="/profile-setup"
          className="absolute top-8 left-8 lg:left-12 flex items-center gap-2 text-ink-soft hover:text-ink transition-colors font-medium text-sm group"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          Voltar
        </Link>

        <div className="w-full max-w-[480px] space-y-8 pt-10 lg:pt-0 animate-in fade-in slide-in-from-left-8 duration-700">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Logo variant="mark" size="md" />
              <div className="text-sm font-semibold text-ink">Pilar</div>
            </div>
            <EtapasProgress etapa={3} rotulos={ROTULOS_CADASTRO_DONO} />
          </div>

          <>
            <div className="space-y-2">
              <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-ink">Confirme seu escritório</h1>
              <p className="text-sm text-ink-soft">
                Já deixamos o que sabemos preenchido. Confira, ajuste o que precisar e siga. Só o nome é obrigatório.
              </p>
            </div>

            <Form {...form}>
              <form onSubmit={form.handleSubmit(salvarEscritorio)} className="space-y-5">
                {empresaId && (
                  <CampoImagem
                    alvo="logo"
                    url={logoUrl}
                    reserva={<Building2 aria-hidden="true" className="h-5 w-5" />}
                    rotulo="Enviar logo"
                    ajuda="Sai no topo das suas propostas em PDF. PNG, JPG ou SVG."
                    enviar={(arquivo) => enviarLogo(empresaId, arquivo)}
                    onEnviada={setLogoUrl}
                  />
                )}

                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem className="space-y-2">
                      <FormLabel className="text-ink-soft font-medium">
                        Nome do escritório <span className="text-danger-mid">*</span>
                      </FormLabel>
                      <FormControl>
                        <div className="relative group">
                          <Building2 className="absolute left-3 top-3 h-4 w-4 text-ink/40 group-focus-within:text-ink transition-colors" />
                          <Input
                            {...field}
                            className="pl-10 h-11 bg-paper-alt border-paper-border focus:border-brand focus:ring-brand/20 transition-all"
                          />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="cnpj"
                    render={({ field }) => (
                      <FormItem className="space-y-2">
                        <FormLabel className="text-ink-soft font-medium">CNPJ</FormLabel>
                        <FormControl>
                          <div className="relative group">
                            <Hash className="absolute left-3 top-3 h-4 w-4 text-ink/40 group-focus-within:text-ink transition-colors" />
                            <Input
                              {...field}
                              placeholder="00.000.000/0000-00"
                              inputMode="numeric"
                              className="pl-10 h-11 bg-paper-alt border-paper-border focus:border-brand focus:ring-brand/20 transition-all"
                              maxLength={18}
                              onChange={(e) => field.onChange(formatarCnpj(e.target.value))}
                            />
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="site"
                    render={({ field }) => (
                      <FormItem className="space-y-2">
                        <FormLabel className="text-ink-soft font-medium">Site</FormLabel>
                        <FormControl>
                          <div className="relative group">
                            <Globe className="absolute left-3 top-3 h-4 w-4 text-ink/40 group-focus-within:text-ink transition-colors" />
                            <Input
                              {...field}
                              placeholder="meusite.com.br"
                              className="pl-10 h-11 bg-paper-alt border-paper-border focus:border-brand focus:ring-brand/20 transition-all"
                            />
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <ResultadoReceita consulta={receita} />

                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem className="space-y-2">
                      <FormLabel className="text-ink-soft font-medium">E-mail do escritório</FormLabel>
                      <div className="relative group">
                        <Mail className="absolute left-3 top-3 h-4 w-4 text-ink/40 group-focus-within:text-ink transition-colors" />
                        <FormControl>
                          <Input
                            {...field}
                            type="email"
                            placeholder="contato@meusite.com.br"
                            className="pl-10 h-11 bg-paper-alt border-paper-border focus:border-brand focus:ring-brand/20 transition-all"
                          />
                        </FormControl>
                      </div>
                      <p className="text-xs text-ink-soft">
                        É para cá que o cliente responde quando recebe uma proposta.
                      </p>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button
                  variant="brand"
                  className="w-full h-11 font-medium shadow-elegant hover:shadow-popover transition-all active:scale-[0.98] text-sm"
                  type="submit"
                  disabled={isLoading}
                >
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
              </form>
            </Form>
          </>
        </div>
      </div>

      <PainelPilar
        className="w-1/2 shrink-0"
        titulo="Agora, o escritório."
        texto="Gestão, projetos e obras no mesmo lugar. Comece por onde dói mais."
      />
    </div>
  );
}

/** O que a Receita tem para o CNPJ digitado (SPEC 149): conferência, sem bloquear o cadastro. */
function ResultadoReceita({ consulta }: { consulta: ConsultaCnpj }) {
  if (consulta.estado === "inativo") return null;
  if (consulta.estado === "consultando") {
    return (
      <p className="flex items-center gap-2 text-xs text-ink-soft" role="status">
        <BusyMark className="h-3.5 w-3.5" /> Consultando a Receita Federal...
      </p>
    );
  }
  if (consulta.estado === "indisponivel") {
    return (
      <p className="text-xs text-ink-soft" role="status">
        A Receita não respondeu agora. Pode seguir: o CNPJ fica salvo e conferimos depois.
      </p>
    );
  }
  if (consulta.estado === "erro") {
    return (
      <p className="text-xs text-ink-soft" role="status">
        {consulta.mensagem}
      </p>
    );
  }
  const { dados } = consulta;
  const ativa = dados.situacao === "ATIVA";
  const local = [dados.endereco?.cidade, dados.endereco?.uf].filter(Boolean).join("/");
  return (
    <div
      role="status"
      className={cn(
        "rounded-lg border px-3 py-2.5 text-sm",
        ativa ? "border-paper-border bg-paper-alt" : "border-warning-mid-border bg-warning-soft"
      )}
    >
      <p className="text-xs text-ink-soft">Receita Federal</p>
      <p className="font-medium text-ink">{dados.razaoSocial}</p>
      <p className={cn("text-xs", ativa ? "text-ink-soft" : "text-warning-strong")}>
        {[ativa ? "Situação ativa" : `Situação: ${dados.situacao.toLowerCase()}`, dados.nomeFantasia, local]
          .filter(Boolean)
          .join(" · ")}
      </p>
    </div>
  );
}
