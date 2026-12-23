import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Check, CheckCircle2, Circle, ChevronRight, ChevronDown, ChevronUp, Lock, X, Rocket } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  useOnboardingProgress,
  type OnboardingSectionView,
  type OnboardingStepView,
} from "@/hooks/useOnboardingProgress";
import { useTemAvisoNoCanto } from "@/lib/avisosCanto";
import { useTelaEstreita } from "@/hooks/use-tela-estreita";
import { useOnboardingState } from "@/hooks/useOnboardingState";
import type { OnboardingPilar } from "@/lib/onboarding/steps";
import { Recolhivel } from "@/components/motion/Recolhivel";

/**
 * Painel flutuante de primeiros passos (canto inferior direito). "Sua conta" e os
 * três pilares (Gestão / Projetos / Obras), na ordem que o escritório escolheu;
 * progresso derivado de dados reais. Admin e convidado veem (SPEC 149), cada um
 * com os passos que pode fazer. Minimiza para uma pílula (estado local) e
 * dispensa de vez (banco).
 */
export function OnboardingChecklist() {
  const navigate = useNavigate();
  const { hasEmpresa, loading, sections, doneSteps, totalSteps, percent, allDone } = useOnboardingProgress();
  const { state, dismiss, setCompleted } = useOnboardingState();

  // null = automático: aberto no computador; pílula no celular e no tablet em pé (o painel cobria a
  // tela no primeiro acesso) e quando há aviso no canto, para os dois caberem. Clique da pessoa vale por cima.
  const [escolha, setEscolha] = useState<boolean | null>(null);
  const temAviso = useTemAvisoNoCanto();
  const telaEstreita = useTelaEstreita();
  // Fechar some na hora; se a gravação falhar, o painel volta com aviso (antes falhava calado).
  const [fechado, setFechado] = useState(false);
  const fechar = async () => {
    setFechado(true);
    try {
      await dismiss();
    } catch {
      setFechado(false);
      toast.error("Não foi possível fechar os primeiros passos");
    }
  };
  const open = escolha ?? !(temAviso || telaEstreita);
  const setOpen = (v: boolean) => setEscolha(v);
  // Só a primeira seção com passo pendente vem aberta: a lista inteira passava da altura da tela.
  // O que a pessoa abrir ou fechar à mão vale por cima disso.
  const [manual, setManual] = useState<Map<OnboardingPilar, boolean>>(new Map());

  useEffect(() => {
    if (allDone && !state.completed_at) void setCompleted();
  }, [allDone, state.completed_at, setCompleted]);

  if (!hasEmpresa || loading || fechado || state.dismissed || sections.length === 0) {
    return null;
  }

  const primeiraPendente = sections.find((sec) => sec.done < sec.total)?.pilar;
  const estaFechada = (pilar: OnboardingPilar) => manual.get(pilar) ?? pilar !== primeiraPendente;
  const toggleSection = (pilar: OnboardingPilar) => {
    setManual((prev) => new Map(prev).set(pilar, !estaFechada(pilar)));
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="pointer-events-auto flex items-center gap-2 rounded-control border border-border bg-card px-3 py-2 text-ink shadow-elegant transition-transform hover:scale-[1.02]"
      >
        <Rocket className="h-4 w-4" />
        {/* No celular fica só o contador: o botão cobria a lista por baixo. */}
        <span className="text-sm font-medium max-md:sr-only">Primeiros passos</span>
        <span className="text-xs font-semibold tabular-nums">
          {doneSteps}/{totalSteps}
        </span>
        <ChevronUp className="h-4 w-4" aria-hidden />
      </button>
    );
  }

  if (allDone) {
    return (
      <div className="pointer-events-auto w-[340px] max-w-[calc(100vw-2rem)]">
        <Card className="border-success-soft-border bg-success-soft">
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3">
              <div className="grid h-9 w-9 place-items-center rounded-full bg-brand">
                <CheckCircle2 className="h-5 w-5 text-ink" />
              </div>
              <div>
                <p className="text-sm font-medium text-ink">Setup concluído</p>
                <p className="text-xs text-ink/60">Seu escritório está pronto para operar.</p>
              </div>
            </div>
            <Button size="sm" variant="ghost" onClick={() => void fechar()}>
              Ok
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="pointer-events-auto w-[360px] max-w-[calc(100vw-2rem)]">
      <Card
        className={cn(
          "overflow-y-auto border-brand/30 shadow-elegant",
          temAviso ? "max-h-[50dvh]" : "max-h-[calc(100dvh-2rem)]"
        )}
      >
        <CardContent className="space-y-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand/15">
                <Rocket className="h-4 w-4 text-ink" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">Primeiros passos</p>
                <p className="text-xs text-ink/60">
                  {doneSteps} de {totalSteps} concluído{doneSteps === 1 ? "" : "s"} · {percent}%
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => setOpen(false)}
                aria-label="Minimizar"
                title="Minimizar"
              >
                <ChevronDown className="h-4 w-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => void fechar()}
                aria-label="Dispensar"
                title="Dispensar (reative em Configurações)"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <Progress value={percent} className="h-1.5" />

          <div className="max-h-[min(50dvh,26rem)] space-y-2 overflow-y-auto overscroll-contain">
            {sections.map((section) => (
              <SectionBlock
                key={section.pilar}
                section={section}
                collapsed={estaFechada(section.pilar)}
                onToggle={() => toggleSection(section.pilar)}
                onStep={(rota) => navigate(rota)}
              />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function SectionBlock({
  section,
  collapsed,
  onToggle,
  onStep,
}: {
  section: OnboardingSectionView;
  collapsed: boolean;
  onToggle: () => void;
  onStep: (rota: string) => void;
}) {
  const done = section.done === section.total;
  return (
    <div className="rounded-lg border border-border-subtle">
      <button type="button" onClick={onToggle} className="flex w-full items-center justify-between gap-2 px-3 py-2">
        <span className="flex items-center gap-2 text-sm font-medium text-ink">
          {section.label}
          <span
            className={cn(
              "rounded-tag px-1.5 py-0.5 text-xs font-semibold tabular-nums",
              done ? "bg-brand-soft text-ink" : "bg-surface-muted text-ink/60"
            )}
          >
            {section.done}/{section.total}
          </span>
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 text-ink/40 transition-transform duration-200 ease-out-quint",
            !collapsed && "rotate-180"
          )}
        />
      </button>

      <Recolhivel aberto={!collapsed} className="space-y-1 px-2 pb-2">
        {section.steps.map((step) => (
          <StepRow key={step.key} step={step} onClick={() => onStep(step.bloqueadoPor[0]?.rota ?? step.rota)} />
        ))}
      </Recolhivel>
    </div>
  );
}

function StepRow({ step, onClick }: { step: OnboardingStepView; onClick: () => void }) {
  const { done } = step;
  const bloqueado = !done && step.bloqueadoPor.length > 0;
  // Bloqueado: o botão leva ao primeiro pré-requisito, e a linha diz o que falta (SPEC 165).
  const falta = step.bloqueadoPor.map((p) =>
    p.titulo.replace(/^(Cadastre|Crie|Abra|Faça|Convide|Monte)\s+(um|uma|seu|sua)?\s*/i, "").toLowerCase()
  );
  const dica = !bloqueado && !done && step.sugeridoAntes.length > 0 ? step.sugeridoAntes[0].titulo : null;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={done}
      aria-label={bloqueado ? `${step.titulo}. Antes: ${step.bloqueadoPor.map((p) => p.titulo).join("; ")}` : undefined}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors",
        done ? "cursor-default bg-brand-soft/50" : "hover:bg-brand/5"
      )}
    >
      {done ? (
        <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand">
          <Check className="h-2.5 w-2.5 text-ink" strokeWidth={3} />
        </span>
      ) : bloqueado ? (
        <Lock className="h-4 w-4 shrink-0 text-ink/30" />
      ) : (
        <Circle className="h-4 w-4 shrink-0 text-ink/25" />
      )}
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block text-[13px] font-medium",
            done ? "text-ink/50 line-through" : bloqueado ? "text-ink/50" : "text-ink"
          )}
        >
          {step.titulo}
          {step.opcional && !done && <span className="ml-1.5 text-xs font-normal text-ink/40">opcional</span>}
        </span>
        {bloqueado ? (
          <span className="mt-0.5 block text-xs leading-snug text-ink/50">
            Falta: {falta.join(" e ")}. Toque para fazer primeiro.
          </span>
        ) : (
          !done && (
            <span className="mt-0.5 block text-xs leading-snug text-ink/50">
              {step.descricao}
              {dica && <span className="block text-ink/40">Antes, de preferência: {dica.toLowerCase()}.</span>}
            </span>
          )
        )}
      </span>
      {!done && <ChevronRight className="h-4 w-4 shrink-0 text-ink/30" />}
    </button>
  );
}
