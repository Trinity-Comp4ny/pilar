import { useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Logo } from "@/components/Logo";
import { EtapasProgress } from "@/components/onboarding/EtapasProgress";
import { PreviaDoApp } from "@/components/onboarding/PreviaDoApp";
import { cn } from "@/lib/utils";
import { MODULES, MODULE_ORDER } from "@/lib/modules";
import type { FeatureModuleId as ModuleId } from "@/lib/features";
import type { TipoObra } from "@/lib/onboarding/fluxosProntos";
import { MAX_DORES, dorPrincipalDe, type Dor, type RespostasOnboarding } from "@/lib/onboarding/dores";
import { ROTULOS_CADASTRO_DONO } from "@/lib/onboarding/etapasCadastro";
import { montarPlano, type PlanoOnboarding } from "@/lib/onboarding/plano";
import {
  TIPOS_NEGOCIO,
  blocosDoInicio,
  diasDoFluxo,
  doresOferecidas,
  entregasDoTipo,
  iniciosOferecidos,
  modulosVisiveis,
  montarFluxo,
  montarFluxosDeObra,
  obrasDoTipo,
  ocultosSugeridos,
  primeiroPasso,
  type Inicio,
  type TipoNegocio,
} from "@/lib/onboarding/personalizacao";
import { FUNCOES, OBJETIVOS, PORTES } from "@/lib/perfilEscritorio";

/** Perguntas do onboarding (SPEC 194 e 198). O número é o que fica gravado em `etapa_atual`. */
const TELA = { negocio: 1, entregas: 2, obra: 3, funcao: 4, dores: 5, porte: 6, inicio: 7, pronto: 8 } as const;

interface OnboardingWizardProps {
  nome: string;
  empresaNome: string;
  respostasIniciais: RespostasOnboarding;
  /** Grava o rascunho a cada tela. Falha aqui não trava a pessoa. */
  onSalvar: (respostas: RespostasOnboarding) => Promise<void> | void;
  /** Última tela: aplica a personalização e leva ao app. */
  onConcluir: (respostas: RespostasOnboarding, plano: PlanoOnboarding) => Promise<void> | void;
  /** Rótulo de cada pergunta e se foi respondida, para telemetria. */
  onResponder?: (pergunta: string, respondeu: boolean) => void;
  concluindo?: boolean;
  /** Volta para a etapa anterior do cadastro (o escritório). */
  onVoltarAoCadastro?: () => void;
}

export function OnboardingWizard({
  nome,
  empresaNome,
  respostasIniciais,
  onSalvar,
  onConcluir,
  onResponder,
  concluindo = false,
  onVoltarAoCadastro,
}: OnboardingWizardProps) {
  const [respostas, setRespostas] = useState<RespostasOnboarding>(respostasIniciais);
  const [tela, setTela] = useState<number>(() => Math.min(Math.max(respostasIniciais.etapaAtual, 1), TELA.pronto));

  const { tipoNegocio, funcao, porte, inicio, modulosOcultos } = respostas.contexto;
  const entregas = respostas.contexto.entregas ?? [];
  const obras = respostas.contexto.obras ?? [];
  const dorPrincipal = dorPrincipalDe(respostas.dores, respostas.dorPrincipal);
  const ocultos = modulosOcultos ?? ocultosSugeridos(tipoNegocio);
  const visiveis = modulosVisiveis(ocultos);
  const blocos = blocosDoInicio({ dores: respostas.dores, funcao, porte, ocultos });
  const temProjetos = !ocultos.includes("projetos");
  const fluxo = temProjetos ? montarFluxo(tipoNegocio, entregas) : null;
  const fluxosDeObra = ocultos.includes("obras") ? [] : montarFluxosDeObra(tipoNegocio, obras);
  const passo = primeiroPasso(inicio);

  const plano = montarPlano({ dores: respostas.dores, dorPrincipal, porte, inicio, ocultos });

  // Quem só gerencia obra não tem fluxo de disciplinas, e quem só projeta não tem fluxo de obra: a pergunta
  // não mudaria nada, então some.
  const telas = [1, 2, 3, 4, 5, 6, 7].filter(
    (t) =>
      (t !== TELA.entregas || entregasDoTipo(tipoNegocio).length > 0) &&
      (t !== TELA.obra || obrasDoTipo(tipoNegocio).length > 0)
  );

  const contexto = (parcial: Partial<RespostasOnboarding["contexto"]>) =>
    setRespostas((r) => ({ ...r, contexto: { ...r.contexto, ...parcial } }));

  const escolherTipo = (tipo: TipoNegocio) => {
    if (tipo === tipoNegocio) return;
    const oferecidas = entregasDoTipo(tipo).map((e) => e.value);
    const dores = respostas.dores.filter((d) => doresOferecidas(ocultosSugeridos(tipo)).some((o) => o.value === d));
    const { modulosOcultos: _ajuste, inicio: _inicio, obras: _obras, ...resto } = respostas.contexto;
    const seguemObras = obras.length > 0 && obrasDoTipo(tipo).length > 0;
    setRespostas({
      ...respostas,
      dores,
      dorPrincipal: dorPrincipalDe(dores, respostas.dorPrincipal),
      contexto: {
        ...resto,
        tipoNegocio: tipo,
        entregas: entregas.filter((e) => oferecidas.includes(e)),
        ...(seguemObras ? { obras } : {}),
      },
    });
  };

  const alternarDor = (dor: Dor) => {
    const marcada = respostas.dores.includes(dor);
    if (!marcada && respostas.dores.length >= MAX_DORES) return;
    const dores = marcada ? respostas.dores.filter((d) => d !== dor) : [...respostas.dores, dor];
    setRespostas({ ...respostas, dores, dorPrincipal: dorPrincipalDe(dores, respostas.dorPrincipal) });
  };

  const alternarModulo = (id: ModuleId, visivel: boolean) => {
    const proximos = visivel ? ocultos.filter((m) => m !== id) : [...ocultos, id];
    // O começo escolhido não pode apontar para um módulo que acabou de sair.
    const segue = !inicio || iniciosOferecidos(proximos).some((i) => i.value === inicio);
    contexto({ modulosOcultos: proximos, ...(segue ? {} : { inicio: undefined }) });
  };

  const irPara = (destino: number) => {
    setTela(destino);
    // No celular a pergunta anterior pode ter sido rolada: a próxima abre pelo topo, com a prévia à vista.
    document.documentElement.scrollTop = 0;
  };

  const avancar = async (pergunta: string, respondeu: boolean) => {
    const destino = telas.find((t) => t > tela) ?? TELA.pronto;
    const proximas = { ...respostas, dorPrincipal, etapaAtual: destino };
    setRespostas(proximas);
    onResponder?.(pergunta, respondeu);
    irPara(destino);
    await onSalvar(proximas);
  };

  const voltar = () => {
    const anterior = telas.filter((t) => t < tela).at(-1);
    if (anterior) irPara(anterior);
    else onVoltarAoCadastro?.();
  };

  const acoes = (pergunta: string, respondeu: boolean) => (
    <Acoes>
      <Voltar onClick={voltar} />
      <Button variant="brand" className="h-11 flex-1" onClick={() => void avancar(pergunta, respondeu)}>
        {respondeu ? "Continuar" : "Pular"} <ArrowRight className="ml-2 h-4 w-4" />
      </Button>
    </Acoes>
  );

  return (
    <div className="landing-grain flex min-h-dvh w-full flex-col bg-paper">
      <header className="mx-auto w-full max-w-6xl space-y-4 px-6 pt-6 lg:pt-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Logo variant="mark" size="md" />
            <span className="text-sm font-semibold text-ink">Pilar</span>
          </div>
          {tela !== TELA.pronto && (
            <span className="text-xs text-ink-soft">
              Pergunta {telas.indexOf(tela) + 1} de {telas.length}
            </span>
          )}
        </div>
        <EtapasProgress etapa={4} rotulos={ROTULOS_CADASTRO_DONO} />
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 content-start gap-6 px-6 py-6 lg:grid-cols-2 lg:content-center lg:items-center lg:gap-12 lg:py-10">
        <PreviaDoApp
          nome={nome}
          modulos={visiveis}
          blocos={blocos}
          fluxo={fluxo && { nomes: fluxo.disciplinas.map((d) => d.nome), dias: diasDoFluxo(fluxo) }}
          fluxosDeObra={fluxosDeObra}
          exemplo={temProjetos && Boolean(tipoNegocio)}
          primeiroPasso={passo?.titulo ?? null}
          className="h-44 lg:order-2 lg:h-auto lg:min-h-[420px]"
        />

        {/* `key` remonta a tela e dispara a animação de entrada a cada pergunta. */}
        <section
          key={tela}
          className="space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-300 motion-reduce:animate-none"
        >
          {tela === TELA.negocio && (
            <>
              <Titulo>Oi, {nome}. O que o seu negócio faz?</Titulo>
              <Apoio>Suas respostas montam a Pilar do {empresaNome}. Esta define o que aparece no menu.</Apoio>
              <Opcoes
                rotulo="Tipo de negócio"
                opcoes={TIPOS_NEGOCIO}
                marcada={(v) => v === tipoNegocio}
                onEscolher={(v) => escolherTipo(v as TipoNegocio)}
              />
              {acoes("negocio", Boolean(tipoNegocio))}
            </>
          )}

          {tela === TELA.entregas && (
            <>
              <Titulo>
                {tipoNegocio === "sob_medida" ? "Por quais etapas o trabalho passa?" : "O que vocês entregam?"}
              </Titulo>
              <Apoio>Marque todas. Elas viram o seu primeiro fluxo, já com tarefas e prazos para você ajustar.</Apoio>
              <Opcoes
                multiplo
                rotulo="Entregas do escritório"
                opcoes={entregasDoTipo(tipoNegocio)}
                marcada={(v) => entregas.includes(v)}
                onEscolher={(v) =>
                  contexto({ entregas: entregas.includes(v) ? entregas.filter((e) => e !== v) : [...entregas, v] })
                }
              />
              {acoes("entregas", entregas.length > 0)}
            </>
          )}

          {tela === TELA.obra && (
            <>
              <Titulo>Que obra vocês fazem?</Titulo>
              <Apoio>Cada uma vira um cronograma pronto, com fases, serviços e prazos para você ajustar.</Apoio>
              <Opcoes
                multiplo
                rotulo="Tipos de obra"
                opcoes={obrasDoTipo(tipoNegocio)}
                marcada={(v) => obras.includes(v as TipoObra)}
                onEscolher={(v) => {
                  const obra = v as TipoObra;
                  contexto({ obras: obras.includes(obra) ? obras.filter((o) => o !== obra) : [...obras, obra] });
                }}
              />
              {acoes("obra", obras.length > 0)}
            </>
          )}

          {tela === TELA.funcao && (
            <>
              <Titulo>Qual é a sua parte?</Titulo>
              <Apoio>Ela define o seu painel, na aba Empresa do Início. Cada colega tem o próprio.</Apoio>
              <Opcoes
                rotulo="Sua função no escritório"
                opcoes={FUNCOES}
                marcada={(v) => v === funcao}
                onEscolher={(v) => contexto({ funcao: v })}
              />
              {acoes("funcao", Boolean(funcao))}
            </>
          )}

          {tela === TELA.dores && (
            <>
              <Titulo>O que mais pesa hoje?</Titulo>
              <Apoio>Escolha até {MAX_DORES}. O que você marcar entra no seu painel do Início.</Apoio>
              <Opcoes
                multiplo
                rotulo="O que mais pesa no escritório"
                opcoes={doresOferecidas(ocultos)}
                marcada={(v) => respostas.dores.includes(v as Dor)}
                cheia={respostas.dores.length >= MAX_DORES}
                onEscolher={(v) => alternarDor(v as Dor)}
              />
              {acoes("dores", respostas.dores.length > 0)}
            </>
          )}

          {tela === TELA.porte && (
            <>
              <Titulo>Quantas pessoas trabalham aí?</Titulo>
              <Apoio>Com equipe maior, a carga de trabalho entra no seu painel.</Apoio>
              <Opcoes
                rotulo="Quantas pessoas trabalham no escritório"
                opcoes={PORTES}
                marcada={(v) => v === porte}
                onEscolher={(v) => contexto({ porte: v })}
              />
              {acoes("porte", Boolean(porte))}
            </>
          )}

          {tela === TELA.inicio && (
            <>
              <Titulo>Por onde você quer começar?</Titulo>
              <Apoio>Vira o seu primeiro passo. O resto continua à mão no Início.</Apoio>
              <Opcoes
                rotulo="Por onde começar"
                opcoes={iniciosOferecidos(ocultos)}
                marcada={(v) => v === inicio}
                onEscolher={(v) => contexto({ inicio: v as Inicio })}
              />
              {acoes("inicio", Boolean(inicio))}
            </>
          )}

          {tela === TELA.pronto && (
            <>
              <Titulo>Sua Pilar está pronta, {nome}</Titulo>
              <Apoio>Montamos com o que você respondeu. Ajuste o menu se quiser: dá para mudar depois.</Apoio>
              <div className="divide-y divide-border">
                {MODULE_ORDER.map((id) => {
                  const visivel = visiveis.includes(id);
                  return (
                    <label key={id} className="flex min-h-14 cursor-pointer items-center justify-between gap-4 py-2.5">
                      <span>
                        <span className="block text-sm font-medium text-ink">{MODULES[id].label}</span>
                        <span className="block text-sm text-ink-soft">
                          {OBJETIVOS.find((o) => o.value === id)?.descricao}
                        </span>
                      </span>
                      <Switch
                        checked={visivel}
                        // Pelo menos um módulo precisa ficar no menu.
                        disabled={visivel && visiveis.length === 1}
                        aria-label={`Mostrar ${MODULES[id].label} no menu`}
                        onCheckedChange={(v) => alternarModulo(id, v)}
                      />
                    </label>
                  );
                })}
              </div>
              <Acoes>
                <Voltar onClick={voltar} />
                <Button
                  variant="brand"
                  className="h-11 flex-1"
                  loading={concluindo}
                  onClick={() => void onConcluir({ ...respostas, dorPrincipal, etapaAtual: TELA.pronto }, plano)}
                >
                  {passo
                    ? passo.titulo
                    : inicio === "trazer"
                      ? "Trazer meus projetos"
                      : inicio === "explorar" && temProjetos
                        ? "Ver o projeto de exemplo"
                        : "Entrar na Pilar"}{" "}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Acoes>
            </>
          )}
        </section>
      </main>
    </div>
  );
}

interface OpcoesProps {
  rotulo: string;
  opcoes: readonly { value: string; label: string; descricao?: string }[];
  marcada: (value: string) => boolean;
  onEscolher: (value: string) => void;
  multiplo?: boolean;
  /** Limite atingido: só dá para desmarcar. */
  cheia?: boolean;
}

function Opcoes({ rotulo, opcoes, marcada, onEscolher, multiplo = false, cheia = false }: OpcoesProps) {
  return (
    <div role={multiplo ? "group" : "radiogroup"} aria-label={rotulo} className="grid gap-2">
      {opcoes.map((o) => {
        const ativa = marcada(o.value);
        return (
          <button
            key={o.value}
            type="button"
            {...(multiplo ? { "aria-pressed": ativa } : { role: "radio", "aria-checked": ativa })}
            aria-label={o.label}
            disabled={!ativa && cheia}
            onClick={() => onEscolher(o.value)}
            className={cn(
              "toque flex min-h-11 items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-left text-sm transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-black/20 disabled:opacity-50",
              ativa ? "border-ink bg-brand-soft text-ink" : "border-paper-border bg-surface-card hover:border-black/20"
            )}
          >
            <span>
              <span className="block font-medium text-ink">{o.label}</span>
              {o.descricao && <span className="block text-ink-soft">{o.descricao}</span>}
            </span>
            <Check
              aria-hidden="true"
              className={cn("h-4 w-4 shrink-0 transition-opacity", ativa ? "opacity-100" : "opacity-0")}
            />
          </button>
        );
      })}
    </div>
  );
}

function Titulo({ children }: { children: React.ReactNode }) {
  return <h1 className="text-balance text-2xl font-semibold tracking-tight text-ink md:text-3xl">{children}</h1>;
}

function Apoio({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-ink-soft">{children}</p>;
}

function Acoes({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center gap-3 pt-2">{children}</div>;
}

function Voltar({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" className="h-11" onClick={onClick}>
      <ArrowLeft className="mr-2 h-4 w-4" /> Voltar
    </Button>
  );
}
