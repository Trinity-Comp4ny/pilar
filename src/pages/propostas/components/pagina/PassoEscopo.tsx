import { useState } from "react";
import { Check, FileText, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { MoneyInput } from "@/components/forms/MoneyInput";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useFluxosDisciplinas } from "@/hooks/useFluxosDisciplinas";
import { formatValorToInput, parseCurrencyString } from "@/lib/currencyUtils";
import { cn } from "@/lib/utils";
import { linhasDoFluxo } from "../../lib/escopo";
import { juntarAoEscopo } from "../../lib/rascunhoEscopo";
import { useMediaDoFluxo } from "../../hooks/useMediaDoFluxo";
import type { PropostaFormulario } from "../../hooks/usePropostaFormulario";
import { DisciplinasEditor } from "../DisciplinasEditor";
import { RascunhoEscopoDialog } from "./RascunhoEscopoDialog";
import { TabelaEscopo } from "./TabelaEscopo";

export function PassoEscopo({ f }: { f: PropostaFormulario }) {
  const { form, setForm, linhas, setLinhas } = f;
  const { data: fluxos = [] } = useFluxosDisciplinas();
  const fluxo = fluxos.find((x) => x.id === form.fluxo_id);
  const { data: media } = useMediaDoFluxo(form.fluxo_id);
  const [trocarPara, setTrocarPara] = useState<string | null | undefined>(undefined);
  const [lendoBriefing, setLendoBriefing] = useState(false);

  // Obra não segue fluxo de disciplinas: é descrição e valor.
  if (form.tipo === "obra") {
    return (
      <Card className="space-y-3 rounded-xl p-4 shadow-none">
        <h2 className="text-sm font-semibold">Itens do escopo</h2>
        <p className="text-xs text-muted-foreground">Opcional. Descreva o que está incluso e o valor.</p>
        <DisciplinasEditor rows={linhas} onChange={setLinhas} modo="itens" />
      </Card>
    );
  }

  const aplicar = (id: string | null) => {
    setForm({ ...form, fluxo_id: id, prazo_estimado_dias: undefined });
    const escolhido = fluxos.find((x) => x.id === id);
    if (escolhido) setLinhas(linhasDoFluxo(escolhido.disciplinas));
    setTrocarPara(undefined);
  };
  const escolher = (id: string | null) => {
    if (id === (form.fluxo_id ?? null)) return;
    // "Em branco" mantém o que está digitado; outro fluxo substitui, e isso se pergunta.
    if (id && linhas.some((l) => l.disciplina.trim())) setTrocarPara(id);
    else aplicar(id);
  };

  const folga = media && f.prazo ? media.dias - f.prazo : 0;
  const chips = [...fluxos.map((x) => ({ id: x.id as string | null, nome: x.nome })), { id: null, nome: "Em branco" }];

  return (
    <div className="space-y-4">
      <Card className="rounded-xl p-4 shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <h2 className="text-sm font-semibold">Fluxo</h2>
          <div className="flex items-center gap-3">
            <Link to="/projetos/fluxos" className="text-xs font-medium text-brand-ink hover:underline">
              Gerenciar fluxos
            </Link>
            <Button size="sm" variant="outline" onClick={() => setLendoBriefing(true)}>
              <FileText className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Escopo pelo briefing
            </Button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Fluxo">
          {chips.map((c) => {
            const ativo = (form.fluxo_id ?? null) === c.id;
            return (
              <button
                key={c.id ?? "branco"}
                type="button"
                aria-pressed={ativo}
                onClick={() => escolher(c.id)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-control border px-3 text-xs font-medium",
                  ativo ? "border-foreground bg-foreground text-background" : "border-input hover:bg-muted"
                )}
              >
                {ativo && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                {c.nome}
              </button>
            );
          })}
        </div>
        {fluxos.length === 0 && (
          <p className="mt-2 text-xs text-muted-foreground">
            Cadastre um fluxo para a proposta já vir com disciplinas, entregáveis e prazos.
          </p>
        )}
        {media && folga > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs">
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              Neste escritório, {fluxo?.nome ?? "este fluxo"} levou em média <b>{media.dias} dias úteis</b> nos últimos{" "}
              {media.projetos} projetos, não {f.prazo}.
            </span>
            <Button size="sm" variant="outline" onClick={() => setForm({ ...form, prazo_estimado_dias: media.dias })}>
              Somar {folga} dias
            </Button>
          </div>
        )}
      </Card>

      <TabelaEscopo linhas={linhas} onChange={setLinhas} totalValor={f.totais.totalValor} />

      <Card className="rounded-xl p-4 shadow-none">
        <h2 className="text-sm font-semibold">Revisão extra (fora do escopo)</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Quanto custa o que passar das revisões incluídas. É o que permite sugerir um aditivo depois.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {(
            [
              ["revisao_extra_hora", "Por hora"],
              ["revisao_extra_prancha", "Por revisão de prancha"],
            ] as const
          ).map(([campo, rotulo]) => (
            <div key={campo} className="space-y-1.5">
              <Label htmlFor={campo}>{rotulo}</Label>
              <MoneyInput
                id={campo}
                value={form[campo] ? formatValorToInput(form[campo] as number) : ""}
                onChange={(v) => setForm({ ...form, [campo]: parseCurrencyString(v) || null })}
              />
            </div>
          ))}
        </div>
      </Card>

      {lendoBriefing && (
        <RascunhoEscopoDialog
          leadId={form.lead_id ?? null}
          fluxoId={form.fluxo_id ?? null}
          onFechar={() => setLendoBriefing(false)}
          onUsar={(itens, r) => {
            setLinhas(juntarAoEscopo(linhas, itens, fluxo?.disciplinas ?? []));
            // Só completa o que está vazio: o que a pessoa escreveu vale mais.
            setForm({
              ...form,
              localizacao: form.localizacao?.trim() ? form.localizacao : (r.local ?? form.localizacao),
              area_m2: form.area_m2 ?? r.area_m2 ?? undefined,
            });
            setLendoBriefing(false);
          }}
        />
      )}

      <ConfirmDialog
        open={trocarPara !== undefined}
        onOpenChange={(open) => !open && setTrocarPara(undefined)}
        title="Trocar o fluxo?"
        description="As disciplinas digitadas são substituídas pelas do novo fluxo."
        confirmText="Substituir"
        onConfirm={() => aplicar(trocarPara ?? null)}
      />
    </div>
  );
}
